const { test } = require("node:test")
const assert = require("node:assert/strict")
const fs = require("node:fs")
const path = require("node:path")
const vm = require("node:vm")
const ts = require("typescript")
const React = require("react")
const { renderToStaticMarkup } = require("react-dom/server")
const resources = { es: require("../src/shared/i18n/locales/es/translation.json"), en: require("../src/shared/i18n/locales/en/translation.json") }

function load(file, overrides = {}, cache = new Map()) {
    file = path.resolve(file)
    if (cache.has(file)) return cache.get(file).exports
    const module = { exports: {} }; cache.set(file, module)
    const source = ts.transpileModule(fs.readFileSync(file, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } }).outputText
    const localRequire = name => {
        if (name in overrides) return overrides[name]
        if (name.startsWith("@/") || name.startsWith(".")) {
            const base = name.startsWith("@/") ? path.resolve("src", name.slice(2)) : path.resolve(path.dirname(file), name)
            return load([`${base}.ts`, `${base}.tsx`].find(candidate => fs.existsSync(candidate)), overrides, cache)
        }
        return require(name)
    }
    vm.runInThisContext(`(function(require,module,exports){${source}\n})`, { filename: file })(localRequire, module, module.exports)
    return module.exports
}
const translator = language => (key, params = {}) => {
    const value = key.split(".").reduce((item, part) => item?.[part], resources[language])
    assert.equal(typeof value, "string", `Missing ${language} translation: ${key}`)
    return value.replace(/\{\{(\w+)\}\}/g, (_, name) => params[name] ?? "")
}
const card = language => load("src/feature/palletKit/component/palletKitTypeCard.component.tsx", { "react-i18next": { useTranslation: () => ({ t: translator(language), i18n: { language } }) } }).PalletKitTypeCard
const stretch = { id: 7, code: "GEN-PAL-0007", displayName: "Stretch genérico", materialType: "STRETCH", unitCost: 0.02, kitQuantityPerPallet: 93.3 }
const props = { type: "STRETCH", materials: [stretch], candidates: [], busy: false, onAdd() {}, onRemove() {}, onQuantity() {} }

for (const language of ["es", "en"]) test(`the kit shows each material's own quantity per pallet and prices with it (${language})`, () => {
    const editable = renderToStaticMarkup(React.createElement(card(language), { ...props, canEdit: true }))
    assert.match(editable, /id="kit-quantity-7"[^>]*value="93.3"/)
    assert.ok(editable.includes(resources[language].palletKit.quantityLabel))
    assert.ok(editable.includes(resources[language].palletKit.metersPerPallet))
    // 0.02 × 93.3 = 1.866 per pallet, from the kit quantity and not a fixed table.
    assert.match(editable, /1\.87/)
    const custom = renderToStaticMarkup(React.createElement(card(language), { ...props, canEdit: true, materials: [{ ...stretch, kitQuantityPerPallet: 50 }] }))
    assert.match(custom, /id="kit-quantity-7"[^>]*value="50"/)
    assert.match(custom, /\$1\.00|1\.00/)
})

test("readers without edit permission see the quantity but cannot change it", () => {
    const html = renderToStaticMarkup(React.createElement(card("es"), { ...props, canEdit: false }))
    assert.ok(!html.includes('id="kit-quantity-7"'))
    assert.ok(html.includes("93.3"))
    assert.ok(html.includes(resources.es.palletKit.quantityLabel))
})

test("the kit API saves the quantity on its own endpoint and the schema requires it on kit materials", async () => {
    const calls = []
    const { setPalletKitQuantityAPI } = load("src/feature/palletKit/api/palletKit.api.ts", {
        "@/shared/api/api": { __esModule: true, default: { put: async (url, body) => { calls.push([url, body]); return { data: { message: "ok" } } } } },
        "@/shared/api/handleApiError": { handleApiError: error => { throw error } },
    })
    assert.deepEqual(await setPalletKitQuantityAPI(7, 50), { message: "ok" })
    assert.deepEqual(calls, [["/pallet-kit/materials/7/quantity", { quantityPerPallet: 50 }]])
    const { palletKitSchema } = load("src/feature/palletKit/schema/palletKit.schema.ts")
    const kit = { complete: true, types: [{ type: "STRETCH", materials: [{ ...stretch, kitQuantityPerPallet: "93.30" }] }] }
    assert.equal(palletKitSchema.parse(kit).types[0].materials[0].kitQuantityPerPallet, 93.3)
    const { kitQuantityPerPallet: _omit, ...withoutQuantity } = stretch
    assert.equal(palletKitSchema.safeParse({ ...kit, types: [{ type: "STRETCH", materials: [withoutQuantity] }] }).success, false)
})

test("type rules mirror the backend: box per box, kit types per pallet, labels without a fixed rule", () => {
    const { typePalletConsumption } = load("src/feature/packaging/util/palletTypeConsumption.ts")
    assert.deepEqual(typePalletConsumption("CAJA"), { quantityBasis: "per_box", quantityValue: 1 })
    assert.deepEqual(typePalletConsumption("TARIMA"), { quantityBasis: "per_pallet", quantityValue: 1 })
    assert.deepEqual(typePalletConsumption("ESQUINERO"), { quantityBasis: "per_pallet", quantityValue: 4 })
    assert.deepEqual(typePalletConsumption("STRETCH"), { quantityBasis: "per_pallet", quantityValue: 93.3 })
    for (const type of ["OTRO", "INDIVIDUAL", "", null, undefined, "toString"]) assert.equal(typePalletConsumption(type), null)
})
