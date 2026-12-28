const { test } = require("node:test")
const assert = require("node:assert/strict")
const fs = require("node:fs")
const path = require("node:path")
const vm = require("node:vm")
const ts = require("typescript")
const React = require("react")
const { renderToStaticMarkup } = require("react-dom/server")

// Materia prima a transformar o comprar en la ficha de producción (2026-12-28): la calcula el backend al cotizar con
// las libras de ESA cotización; la ficha solo la muestra y suma el pedido. Una PCI se compra, nunca se transforma.

async function setup() {
    const renderer = await import("@react-pdf/renderer")
    const read = language => JSON.parse(fs.readFileSync(`src/shared/i18n/locales/${language}/translation.json`, "utf8"))
    const i18next = require("i18next").createInstance()
    await i18next.init({ lng: "es", resources: { es: { translation: read("es") }, en: { translation: read("en") } }, interpolation: { escapeValue: false } })
    // Primitivas de react-pdf como HTML simple para leer el texto; el PDF real usa el renderer de verdad.
    const htmlPdf = {
        Document: ({ children }) => React.createElement("main", null, children), Page: ({ children }) => React.createElement("section", null, children),
        View: ({ children }) => React.createElement("div", null, children), Text: ({ children }) => React.createElement("p", null, children),
        StyleSheet: { create: styles => styles },
    }
    function loader(pdf) {
        const cache = new Map()
        return function load(file) {
            file = path.resolve(file)
            if (cache.has(file)) return cache.get(file).exports
            const module = { exports: {} }; cache.set(file, module)
            const source = ts.transpileModule(fs.readFileSync(file, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } }).outputText
            const localRequire = name => {
                if (name === "@react-pdf/renderer") return pdf
                if (name === "react-i18next") return { useTranslation: () => ({ t: i18next.t.bind(i18next), i18n: i18next }) }
                if (name.startsWith("@/") || name.startsWith(".")) {
                    const base = name.startsWith("@/") ? path.resolve("src", name.slice(2)) : path.resolve(path.dirname(file), name)
                    return load([`${base}.ts`, `${base}.tsx`].find(candidate => fs.existsSync(candidate)))
                }
                return require(name)
            }
            vm.runInThisContext(`(function(require,module,exports){${source}\n})`, { filename: file })(localRequire, module, module.exports)
            return module.exports
        }
    }
    return { renderer, i18next, html: loader(htmlPdf), real: loader(renderer) }
}
const ready = setup()

const breakdown = (rawMaterialSupply, rawMaterials = [{ rawMaterialId: 1, code: "PCS1020102", displayName: "Piña", percentage: 60, gramsPerUnit: 600, quantityPerUnit: 1.3, totalUnits: 300, unitCost: 1, lineTotal: 1 }]) => ({
    production: { productId: 5, skuCode: "PTC1240168", kind: "fixed", boxesPerPallet: 100, bagsPerBox: 1, netWeightGrams: 13607.7711 },
    rawMaterials, ...(rawMaterialSupply ? { rawMaterialSupply } : {}),
    ingredients: [], unitMaterials: [], intermediateMaterials: [], palletMaterials: [], transport: { destinationId: null, displayName: "", baseCost: 0 },
})
const pineapple = (requiredPounds, inputPounds, code = "PCS1020102") => ({ rawMaterialId: 1, code, displayName: "Piña chunks", supply: "transformed", requiredPounds, transformation: {
    id: 7, revision: 2, sourceCode: "MP11101", sourceName: "PIÑA", yieldPercentage: 55, inputPounds, lossPounds: Math.round((inputPounds - requiredPounds) * 10000) / 10000,
    stages: [{ stage: "trimming", templateCode: "MOD-1LNDTA", lineName: "LINEA DIRECTA IQF1 AM", estimatedHours: 4.6889 }, { stage: "processing", templateCode: "MOD-1PIQ1A", lineName: "IQF1 AM", estimatedHours: 2.2651 }],
} })
// Jugo: su materia prima va en litros (sin gramos por unidad), igual que fixedQuote.service.ts en el backend.
const juiceRawMaterials = [{ rawMaterialId: 9, displayName: "Pulpa de mango", percentage: 100, quantityUnit: "LITRO", quantityPerUnit: 0.5, totalUnits: 100, unitCost: 2, lineTotal: 100 }]
const blueberry = requiredPounds => ({ rawMaterialId: 2, code: "PCI1010101", displayName: "Arándano entero", supply: "imported", requiredPounds })
const line = (productDisplayName, requestedPallets, supply, rawMaterials) => ({ destinationId: null, productDisplayName, variantLabel: "30 lb", requestedPallets, totalUnits: requestedPallets * 100,
    boxesPerPallet: 100, rawMaterialCost: 1, unitPackagingCost: 0, intermediatePackagingCost: 0, palletMaterialCost: 0, transportCost: 0, totalCost: 1, breakdown: breakdown(supply, rawMaterials) })

function orderFixture() {
    return [
        // 3 palets: 6,000 lb de piña (10,909.0909 de origen) + 3,000 lb de arándano.
        line("Mix tropical 3 palets", 3, [pineapple(6000, 10909.0909), blueberry(3000)]),
        // 1 palet: otra PCS del MISMO origen y más arándano: el total del pedido suma por código.
        line("Piña 1 palet", 1, [pineapple(2000, 3636.3636, "PCS1020202"), blueberry(1000)]),
        // Guardada antes de este cálculo: no se inventa nada.
        line("Cotización anterior", 2, undefined),
        // Jugo en litros: no lleva este cálculo y no se marca como faltante.
        line("Jugo de mango", 1, undefined, juiceRawMaterials),
    ]
}
const props = lines => ({ lines, clientName: "WALMART", orderId: "PEDIDO-DEMO", salespersonName: "Administración", quoteDate: new Date("2026-12-28T12:00:00Z") })

test("each line shows what to transform from its source and what to buy, with this quote's pounds", async () => {
    const { html } = await ready
    const { QuoteProductionDocument } = html("src/feature/quote/component/quoteProductionDocument.component.tsx")
    const text = renderToStaticMarkup(React.createElement(QuoteProductionDocument, props(orderFixture()))).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ")
    assert.ok(text.includes("Materia prima a transformar o comprar"))
    assert.ok(text.includes("PCS1020102 · Piña chunks Transformar MP11101 · PIÑA (recuperación 55 %)"))
    assert.ok(text.includes("Recorte · MOD-1LNDTA: 4.69 h"))
    assert.ok(text.includes("Proceso · MOD-1PIQ1A: 2.27 h"))
    assert.ok(text.includes("6,000 lb 10,909.09 lb 4,909.09 lb"))
    assert.ok(text.includes("PCI1010101 · Arándano entero PCI importada: se compra, no se transforma 3,000 lb — —"))
    // Solo la cotización anterior lo avisa; el jugo no.
    assert.equal(text.split("Materia prima a transformar: no disponible para esta línea.").length - 1, 1)
    // Total del pedido: el origen MP11101 suma las dos PCS (10,909.0909 + 3,636.3636) y el arándano, sus dos líneas.
    assert.ok(text.includes("Materia prima a transformar o comprar del pedido"))
    assert.ok(text.includes("MP11101 PIÑA Transformar para PCS1020102, PCS1020202 · merma 6,545.45 lb 14,545.45 lb"))
    assert.ok(text.includes("PCI1010101 Arándano entero Comprar (PCI importada) 4,000 lb"))
    assert.ok(text.includes("No incluye 1 línea sin este cálculo."))
})

test("the order total adds each source once, keeps PCI apart and never merges materials without a code", async () => {
    const { html } = await ready
    const { consolidateProductionSupply, expectsProductionSupply, productionSupply } = html("src/feature/quote/util/quoteProductionData.ts")
    const lines = orderFixture()
    assert.equal(productionSupply(lines[2]), null)
    const { rows, missingLines } = consolidateProductionSupply(lines)
    assert.equal(missingLines, 1)
    assert.deepEqual(rows.map(row => [row.supply, row.code, Math.round(row.pounds * 10000) / 10000]), [["transformed", "MP11101", 14545.4545], ["imported", "PCI1010101", 4000]])
    const unnamed = { rawMaterialId: 9, displayName: "Sin código", supply: "untracked", requiredPounds: 5 }
    assert.equal(consolidateProductionSupply([line("A", 1, [unnamed, { ...unnamed, rawMaterialId: 10 }])]).rows.length, 2)
    // Un jugo (materia prima en litros, sin peso) no cuenta como línea sin el cálculo.
    assert.equal(expectsProductionSupply(lines[3]), false)
    assert.equal(consolidateProductionSupply([line("Jugo", 1, undefined, juiceRawMaterials)]).missingLines, 0)
})

// El reporte de producción lee cada cotización guardada con el esquema admin: el cálculo tiene que llegar intacto al PDF.
test("the production report keeps the raw material to transform of each saved quote", async () => {
    const { html } = await ready
    const { productionOrderListResponseSchema } = html("src/feature/productionOrder/schema/productionOrder.schema.ts")
    const [first, , old] = orderFixture()
    const saved = (line, id) => ({ ...line, id, quoteKind: "fixed", createdAt: "2026-12-28T12:00:00.000Z" })
    const response = { data: [{ id: "PEDIDO-DEMO", clientName: "WALMART", createdAt: "2026-12-28T12:00:00.000Z", salesperson: { id: 1, name: "Administración", isAdmin: true },
        lines: [saved(first, 41), saved(old, 42)] }] }
    const [line, oldLine] = productionOrderListResponseSchema.parse(response).data[0].lines
    assert.deepEqual(line.breakdown.rawMaterialSupply, first.breakdown.rawMaterialSupply)
    assert.equal(oldLine.breakdown.rawMaterialSupply, undefined)
    // Un cálculo con otra forma no rompe el reporte: se trata como cotización sin el cálculo.
    const broken = saved({ ...first, breakdown: { ...first.breakdown, rawMaterialSupply: [{ supply: "transformed" }] } }, 43)
    assert.equal(productionOrderListResponseSchema.parse({ data: [{ ...response.data[0], lines: [broken] }] }).data[0].lines[0].breakdown.rawMaterialSupply, undefined)
})

test("the real PDF renders in Spanish and English", async () => {
    const { renderer, real, i18next } = await ready
    const { QuoteProductionDocument } = real("src/feature/quote/component/quoteProductionDocument.component.tsx")
    const output = path.resolve("artifacts/quote-production-supply")
    fs.mkdirSync(output, { recursive: true })
    for (const language of ["es", "en"]) {
        await i18next.changeLanguage(language)
        const file = path.join(output, `production-supply-${language}.pdf`)
        await renderer.renderToFile(React.createElement(QuoteProductionDocument, props(orderFixture())), file)
        assert.match(fs.readFileSync(file).subarray(0, 5).toString(), /^%PDF-/)
    }
    await i18next.changeLanguage("es")
})

test("the supply texts exist in both languages", () => {
    const keys = ["title", "consolidatedTitle", "material", "how", "inProduct", "toTransform", "loss", "pounds", "transformed", "imported", "untracked", "stageHours", "hoursNote", "transformInto", "buy", "unavailable", "missingLines_one", "missingLines_other"]
    for (const language of ["es", "en"]) {
        const supply = JSON.parse(fs.readFileSync(`src/shared/i18n/locales/${language}/translation.json`, "utf8")).quote.production.supply
        for (const key of keys) assert.ok(supply[key], `${language}: ${key}`)
    }
    // "55 %" no se parte en el PDF: el porcentaje va con espacio que no se corta.
    const es = JSON.parse(fs.readFileSync("src/shared/i18n/locales/es/translation.json", "utf8")).quote.production.supply
    assert.ok(es.transformed.includes("{{yield}}\u00a0%"))
})
