const { test } = require("node:test")
const assert = require("node:assert/strict")
const fs = require("node:fs")
const path = require("node:path")
const vm = require("node:vm")
const ts = require("typescript")
const React = require("react")
const { renderToStaticMarkup } = require("react-dom/server")
const { createInstance } = require("i18next")

function loader(overrides = {}) {
    overrides = {
        "@/shared/api/handleApiError": { handleApiError: error => { throw error } },
        "../api/processingCost.api": { getProcessingCostRevisionsAPI: async () => [] },
        ...overrides,
    }
    const cache = new Map()
    function load(file) {
        file = path.resolve(file)
        if (cache.has(file)) return cache.get(file).exports
        const module = { exports: {} }; cache.set(file, module)
        const source = ts.transpileModule(fs.readFileSync(file, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } }).outputText
        const localRequire = name => {
            if (name in overrides) return overrides[name]
            if (name.startsWith("@/") || name.startsWith(".")) {
                const base = name.startsWith("@/") ? path.resolve("src", name.slice(2)) : path.resolve(path.dirname(file), name)
                return load([`${base}.ts`, `${base}.tsx`].find(candidate => fs.existsSync(candidate)))
            }
            return require(name)
        }
        vm.runInThisContext(`(function(require,module,exports){${source}\n})`, { filename: file })(localRequire, module, module.exports)
        return module.exports
    }
    return load
}

const cost = { id: 7, isActive: true, displayName: "Comisión Vendedor", code: "CV-002", costType: "sales", calculationType: "per_weight", currency: "GTQ", value: 0.1852, valueGtq: 0.18521076, translations: [], createdAt: "2026-11-30T14:00:00.000Z", updatedAt: "2026-11-30T14:00:00.000Z" }
const snapshot = { value: "0.1852", valueGtq: "0.18521076", currency: "GTQ", calculationType: "per_weight", isActive: true, displayName: cost.displayName, code: cost.code, costType: cost.costType, translations: [] }
const revision = { id: 1, processingCostId: 7, revision: 2, before: snapshot, after: { ...snapshot, value: "0.1752", valueGtq: "0.17521076" }, createdById: 42, createdBy: { id: 42, name: "Synthetic manager" }, createdAt: cost.createdAt, reason: "Synthetic rate reduction" }
// "Rubro de costo" (costItem) se eliminó el 2026-12-03: la etiqueta es código · nombre.
const weight = (id, type, lineTotal, code = null, name = null) => ({ processingCostId: id, displayName: name ?? `Cost ${id}`, value: 0.1, totalWeightPounds: 1000, lineTotal, ...(type ? { costType: type } : {}), code })
function quote() {
    return { destinationId: null, productDisplayName: "Synthetic product", variantLabel: "Synthetic pound", requestedPallets: 1, totalUnits: 1000, boxesPerPallet: 10, rawMaterialCost: 900, ingredientCost: 5, unitPackagingCost: 100, intermediatePackagingCost: 20, processingCostTotal: 80.0422, palletMaterialCost: 30, percentageCostTotal: 56.6521, transportCost: 50, adjustmentCost: 2, totalCost: 1243.6943,
        breakdown: { rawMaterials: [], ingredients: [], unitMaterials: [], intermediateMaterials: [], palletMaterials: [], transport: { destinationId: null, displayName: "No destination", baseCost: 50 },
            processingCosts: [weight(1, "manufacturing", 30.0569, "CF-001", "Indirect labor"), weight(2, "manufacturing", 19.2308, "CF-002", "Energy"), weight(3, "manufacturing", 5.0095, "CF-003", "Laboratory"), weight(4, "sales", 23.745, "CV-002", "Comisión Vendedor"), weight(6, null, 2, "OLD", "Legacy item")],
            percentageCosts: [{ processingCostId: 5, displayName: "Contingency", code: "OTHER-1", costType: "other", value: 5, baseAmount: 1133.0422, lineTotal: 56.6521 }] } }
}

test("quote read schema preserves optional classification and reads old snapshots without inference", () => {
    const { quoteLineSchema } = loader()("src/feature/quote/schema/quote.schema.ts")
    const input = quote(); const frozen = structuredClone(input)
    const parsed = quoteLineSchema.parse(input)
    assert.equal(parsed.breakdown.processingCosts[3].code, "CV-002")
    assert.equal(parsed.breakdown.processingCosts[3].displayName, "Comisión Vendedor")
    // Cotizaciones viejas con "Rubro de costo" se siguen leyendo; el campo se ignora.
    const legacy = quote(); legacy.breakdown.processingCosts[3].costItem = "Comisión Vendedor"
    assert.equal(quoteLineSchema.parse(legacy).breakdown.processingCosts[3].costItem, undefined)
    assert.equal(parsed.breakdown.processingCosts[3].costType, "sales")
    assert.equal(parsed.breakdown.percentageCosts[0].costType, "other")
    delete input.breakdown.processingCosts[0].costType
    const old = quoteLineSchema.parse(input)
    assert.equal(old.breakdown.processingCosts[0].costType, undefined)
    assert.equal(old.totalCost, frozen.totalCost)
    assert.deepEqual(parsed, frozen)
})

test("admin display groups per-weight and percentage lines by type without changing quote totals", () => {
    const { groupProcessingCosts, processingCostLabel } = loader()("src/feature/quote/util/processingCostGroups.ts")
    const input = quote(); const before = structuredClone(input)
    const groups = groupProcessingCosts(input.breakdown)
    assert.deepEqual(groups.map(({ type, subtotal }) => [type, subtotal]), [["manufacturing", 54.2972], ["sales", 23.745], ["other", 56.6521], ["unclassified", 2]])
    assert.equal(processingCostLabel(input.breakdown.processingCosts[3]), "CV-002 · Comisión Vendedor")
    assert.equal(processingCostLabel(weight(1, null, 0)), "Cost 1")
    assert.deepEqual(input, before)
    assert.deepEqual(groupProcessingCosts({}), [])
})

test("same type combines weight and percentage amounts; missing and null types remain unclassified", () => {
    const { groupProcessingCosts } = loader()("src/feature/quote/util/processingCostGroups.ts")
    const data = { processingCosts: [weight(1, "sales", 0.1), weight(2, "sales", 0.2), { ...weight(3, null, 0), costType: null }], percentageCosts: [{ ...weight(4, "sales", 0.0001), baseAmount: 1 }] }
    const groups = groupProcessingCosts(data)
    assert.equal(groups[0].subtotal, 0.3001)
    assert.equal(groups[0].entries.length, 3)
    assert.equal(groups[1].type, "unclassified")
    assert.equal(groups[1].subtotal, 0)
})

test("optional change reason and active status survive validation without becoming audit actor fields", () => {
    const { createProcessingCostSchema, updateProcessingCostSchema } = loader()("src/feature/processingCost/schema/processingCost.schema.ts")
    const input = { displayName: cost.displayName, value: cost.valueGtq, calculationType: "per_weight", currency: "GTQ", reason: " Lower rate " }
    assert.equal(createProcessingCostSchema.parse(input).reason, "Lower rate")
    assert.equal(updateProcessingCostSchema.parse({ ...input, isActive: false, createdById: 999 }).isActive, false)
    assert.equal(updateProcessingCostSchema.parse(input).createdById, undefined)
    assert.equal(createProcessingCostSchema.safeParse({ ...input, reason: "x".repeat(501) }).success, false)
    delete input.reason
    assert.equal(createProcessingCostSchema.safeParse(input).success, true)
    assert.equal(updateProcessingCostSchema.parse({ ...input, translations: { en: { displayName: "" } } }).translations.en.displayName, undefined)
})

test("history parser retains precise before/after and a creation revision", () => {
    const { processingCostRevisionSchema } = loader()("src/feature/processingCost/schema/processingCost.schema.ts")
    assert.deepEqual(processingCostRevisionSchema.parse(revision), revision)
    assert.equal(processingCostRevisionSchema.parse({ ...revision, revision: 1, before: null, reason: null }).before, null)
    assert.equal(processingCostRevisionSchema.parse({ ...revision, createdBy: { id: 42, name: null } }).createdBy.name, null)
    assert.equal(processingCostRevisionSchema.safeParse({ ...revision, revision: 0 }).success, false)
})

test("edit mapping resets reason and preserves exact source and inactive status", () => {
    const { toProcessingCostFormValues } = loader()("src/feature/processingCost/util/processingCostForm.ts")
    assert.deepEqual(toProcessingCostFormValues({ ...cost, isActive: false }), { displayName: cost.displayName, value: 0.18521076, currency: "GTQ", calculationType: "per_weight", isActive: false, reason: "", code: cost.code, costType: "sales", translations: { en: { displayName: "" } } })
})

test("history value formatting uses GTQ source, currency transitions, zero and percent", () => {
    const { revisionValue, revisionChanges } = loader()("src/feature/processingCost/util/processingCostHistory.ts")
    assert.match(revisionValue(snapshot, "en"), /GTQ 0\.18521076/)
    assert.match(revisionValue({ ...snapshot, valueGtq: "0.00000000" }, "es"), /0\.00000000/)
    assert.match(revisionValue({ ...snapshot, currency: "USD", value: "0.2500", valueGtq: null }, "en"), /USD 0\.2500/)
    assert.equal(revisionValue({ ...snapshot, calculationType: "percentage", currency: "USD", value: "2.0000" }, "en"), "2.0000%")
    assert.deepEqual(revisionChanges(snapshot, snapshot), [])
    assert.deepEqual(revisionChanges(null, snapshot), [])
    assert.deepEqual(revisionChanges(snapshot, { ...snapshot, isActive: false, costType: "other" }).map(item => item.field), ["costType", "isActive"])
})

test("real cost API sends the reason and parses authenticated revision responses", async () => {
    const calls = []
    const load = loader({ "@/shared/api/api": { __esModule: true, default: { get: async url => { calls.push(["get", url]); return { data: { data: [revision] } } }, put: async (url, body) => { calls.push(["put", url, body]); return { data: { message: "Saved", data: cost } } } } } })
    const api = load("src/feature/processingCost/api/processingCost.api.ts")
    const input = { value: 0.18521076, calculationType: "per_weight", reason: "Rate review" }
    await api.updateProcessingCostAPI(7, input)
    assert.deepEqual(calls[0], ["put", "/processing-costs/7", input])
    assert.deepEqual(await api.getProcessingCostRevisionsAPI(7), [revision])
    assert.deepEqual(calls[1], ["get", "/processing-costs/7/revisions"])
})

for (const language of ["es", "en"]) {
    test(`admin grouped breakdown and history render in ${language}`, async () => {
        const i18n = createInstance()
        await i18n.init({ lng: language, resources: { [language]: { translation: require(`../src/shared/i18n/locales/${language}/translation.json`) } }, interpolation: { escapeValue: false } })
        const load = loader({ "react-i18next": { useTranslation: () => ({ t: i18n.t.bind(i18n), i18n }) }, "@tanstack/react-query": { useQuery: () => ({ data: [revision] }) } })
        const { QuoteResultCard } = load("src/feature/quote/component/quoteResultCard.component.tsx")
        const rendered = renderToStaticMarkup(React.createElement(QuoteResultCard, { result: quote(), isPending: false }))
        for (const type of ["manufacturing", "sales", "other"]) assert.ok(rendered.includes(i18n.t(`processingCost.form.costTypeOptions.${type}`)))
        assert.ok(rendered.includes(i18n.t("quote.costGroups.unclassified")))
        assert.ok(rendered.includes("CV-002 · Comisión Vendedor"))
        assert.ok(rendered.includes("$54.30")); assert.ok(rendered.includes("$23.75"))
        const { ProcessingCostHistory } = load("src/feature/processingCost/component/processingCostHistory.component.tsx")
        const html = renderToStaticMarkup(React.createElement(ProcessingCostHistory, { processingCostId: 7 }))
        assert.ok(html.includes("0.18521076")); assert.ok(html.includes("0.17521076"))
        assert.ok(html.includes("Synthetic manager")); assert.ok(html.includes(revision.reason))
        assert.ok(!html.includes("processingCost.history."))
    })
}

test("representative parsing and card omit commission, codes, type and amounts", () => {
    const { representativeQuoteLineSchema } = loader()("src/feature/quote/schema/quote.schema.ts")
    const representative = representativeQuoteLineSchema.parse(quote())
    const serialized = JSON.stringify(representative)
    assert.doesNotMatch(serialized, /CV-002|Comisión|costType|costItem|processingCosts|percentageCosts|totalCost/)
    const { QuoteResultCard } = loader({ "react-i18next": { useTranslation: () => ({ t: key => key }) } })("src/feature/quote/component/quoteResultCard.component.tsx")
    const html = renderToStaticMarkup(React.createElement(QuoteResultCard, { result: representative, isPending: false }))
    assert.doesNotMatch(html, /CV-002|Comisión|costType|costItem|54\.30|23\.75/)
})

test("history displays loading, error and empty states in place", () => {
    for (const [state, expected] of [[{ isLoading: true }, "common.loading"], [{ isError: true }, "common.loadError"], [{ data: [] }, "processingCost.history.empty"]]) {
        const { ProcessingCostHistory } = loader({ "react-i18next": { useTranslation: () => ({ t: key => key, i18n: { language: "en" } }) }, "@tanstack/react-query": { useQuery: () => state } })("src/feature/processingCost/component/processingCostHistory.component.tsx")
        assert.ok(renderToStaticMarkup(React.createElement(ProcessingCostHistory, { processingCostId: 7 })).includes(expected))
    }
})
