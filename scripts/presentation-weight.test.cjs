const { test } = require("node:test")
const assert = require("node:assert/strict")
const fs = require("node:fs")
const path = require("node:path")
const vm = require("node:vm")
const ts = require("typescript")

// Libra legal y peso neto exacto (2026-12-28): 1 lb = 453.59237 g, 1 oz = 1/16 lb; el peso neto se guarda con 6
// decimales, igual que el backend.
function load(file, cache = new Map()) {
    file = path.resolve(file)
    if (cache.has(file)) return cache.get(file).exports
    const module = { exports: {} }
    cache.set(file, module)
    const source = ts.transpileModule(fs.readFileSync(file, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText
    const localRequire = name => {
        if (!name.startsWith("@/") && !name.startsWith(".")) return require(name)
        const base = name.startsWith("@/") ? path.resolve("src", name.slice(2)) : path.resolve(path.dirname(file), name)
        return load([`${base}.ts`, `${base}.tsx`].find(candidate => fs.existsSync(candidate)), cache)
    }
    vm.runInThisContext(`(function(require,module,exports){${source}\n})`, { filename: file })(localRequire, module, module.exports)
    return module.exports
}
const read = file => fs.readFileSync(path.resolve(file), "utf8")
const { toExactGrams } = load("src/feature/presentation/util/presentationWeight.ts")
const { createPresentationSchema } = load("src/feature/presentation/schema/presentation.schema.ts")

test("the package weight converts to exact grams with the legal pound", () => {
    assert.equal(toExactGrams("16", "oz"), 453.59237)
    assert.equal(toExactGrams("1", "lb"), 453.59237)
    assert.equal(toExactGrams("12", "oz"), 340.194278)
    assert.equal(toExactGrams("10", "oz"), 283.495231)
    assert.equal(toExactGrams("1.5", "lb"), 680.388555)
    assert.equal(toExactGrams(".5", "lb"), 226.796185)
    assert.equal(toExactGrams("30", "lb"), 13607.7711)
    assert.equal(toExactGrams("2", "kg"), 2000)
    assert.equal(toExactGrams(" 0.15 ", "kg"), 150)
})

test("the seventh decimal rounds half up, like the server and PostgreSQL round()", () => {
    // 1 oz = 28.349523125 g; 4 oz = 113.3980925 g is an exact half: it goes up, not to the even digit.
    assert.equal(toExactGrams("1", "oz"), 28.349523)
    assert.equal(toExactGrams("4", "oz"), 113.398093)
    assert.equal(toExactGrams("5", "oz"), 141.747616)
})

test("anything that is not a positive amount with up to 6 decimals gives no weight", () => {
    for (const amount of ["", " ", "0", "0.0000001", "-1", "abc", "1e3", "1.1234567", "5.", "1,5"]) assert.equal(toExactGrams(amount, "oz"), null, amount)
    assert.equal(toExactGrams("300000", "lb"), null)
})

test("every converted weight is accepted by the presentation schema, which now keeps 6 decimals", () => {
    for (const [amount, unit] of [["16", "oz"], ["12", "oz"], ["4", "oz"], ["1.5", "lb"], ["30", "lb"], ["2", "kg"]]) {
        const grams = toExactGrams(amount, unit)
        assert.equal(createPresentationSchema.safeParse({ displayLabel: "Bolsa", netWeightGrams: grams }).success, true, `${amount} ${unit}`)
    }
    const tooPrecise = createPresentationSchema.safeParse({ displayLabel: "Bolsa", netWeightGrams: 453.5923701 })
    assert.equal(tooPrecise.success, false)
    assert.equal(tooPrecise.error.issues[0].message, "errors.zod.maxDecimals6")
})

test("the unit catalog and the recipe pounds share the legal pound", () => {
    const { getUnitCatalogEntry } = load("src/feature/unit/constant/unitCatalog.ts")
    const { GRAMS_PER_POUND, boxWeightPounds } = load("src/feature/product/util/recipePounds.ts")
    assert.equal(getUnitCatalogEntry("pound").baseFactor, 453.59237)
    assert.equal(getUnitCatalogEntry("ounce").baseFactor, 28.349523)
    assert.equal(GRAMS_PER_POUND, 453.59237)
    assert.equal(boxWeightPounds(5, 453.59237), 5)
})

test("the presentation form offers the converter on every screen that creates or edits a presentation", () => {
    const form = read("src/feature/presentation/component/presentationForm.component.tsx")
    assert.match(form, /<PresentationWeightConverter/)
    assert.match(form, /setValue\("netWeightGrams" as Path<T>, grams as PathValue<T, Path<T>>, \{ shouldDirty: true, shouldValidate: true \}\)/)
    for (const file of ["src/feature/presentation/page/createPresentation.page.tsx", "src/feature/presentation/page/editPresentation.page.tsx", "src/feature/presentation/component/createPresentationModal.component.tsx"]) {
        assert.match(read(file), /<PresentationForm register=\{register\} setValue=\{setValue\} errors=\{errors\} \/>/, file)
    }
    const converter = read("src/feature/presentation/component/presentationWeightConverter.component.tsx")
    assert.match(converter, /type="button"|<Button variant="secondary"/)
    assert.match(converter, /disabled=\{grams == null\}/)
})
