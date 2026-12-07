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


const line = (id, code, value, total, pallets=1) => ({ processingCostId: id, code, costType: "distribution", displayName: `Synthetic ${code}`, currency: "GTQ", valueGtq: [831.88546, 586.11, 1590.1398744][id - 4], gtqPerUsd: 7.8, rateDate: "2026-11-30", value, pallets, lineTotal: total })
function quote(term="delivered") {
    const palletCosts = term === "exw" ? [] : [line(4,"CD-004",106.65198205,106.652),line(5,"CD-005",75.14230769,75.1423),line(6,"CD-006",203.86408646,203.8641)]
    return { productVariantId: 1, destinationId: null, productDisplayName: "Synthetic product", variantLabel: "1 lb", requestedPallets: 1, totalUnits: 1000, boxesPerPallet: 10,
        rawMaterialCost: 900, ingredientCost: 5, unitPackagingCost: 100, intermediatePackagingCost: 20, processingCostTotal: 78.0422, palletCostTotal: term === "exw" ? 0 : 385.6584, palletMaterialCost: 30, percentageCostTotal: 56.6521, transportCost: 50, adjustmentCost: 2, totalCost: term === "exw" ? 1241.6943 : 1627.3527,
        breakdown: { deliveryTerm: term, palletCosts, rawMaterials: [], ingredients: [], unitMaterials: [], intermediateMaterials: [], palletMaterials: [], processingCosts: [{ processingCostId: 1, displayName: "Manufacturing", code: "CF-001", costType: "manufacturing", value: .1, totalWeightPounds: 1000, lineTotal: 54.2972 },{ processingCostId: 2, displayName: "Seller", code: "CV-002", costType: "sales", value: .1, totalWeightPounds: 1000, lineTotal: 23.745 }],
            percentageCosts: [{ processingCostId: 3, displayName: "Contingency", value: 5, baseAmount: 1133.0422, lineTotal: 56.6521, costType: "other" }], transport: { destinationId: null, displayName: "Transport", baseCost: 50 } } }
}
const snapshot = { displayName: "Handling", code: "CD-004", costType: "distribution", calculationType: "per_pallet", currency: "GTQ", value: "831.8855", valueGtq: "831.88546000", isActive: true, translations: [] }

test("per-pallet form accepts USD/GTQ and distribution, rejects zero/negative and GTQ percentages", () => {
    const { createProcessingCostSchema, updateProcessingCostSchema } = loader()("src/feature/processingCost/schema/processingCost.schema.ts")
    for (const currency of ["USD", "GTQ"]) {
        const input = { displayName: "Handling", code: "CD-004", costType: "distribution", calculationType: "per_pallet", currency, value: 831.88546 }
        assert.equal(createProcessingCostSchema.parse(input).value, input.value)
        assert.equal(updateProcessingCostSchema.parse(input).calculationType, "per_pallet")
        for (const value of [0, -1]) {
            assert.equal(createProcessingCostSchema.safeParse({ ...input, value }).success, false)
            assert.equal(updateProcessingCostSchema.safeParse({ ...input, value }).success, false)
        }
        assert.equal(createProcessingCostSchema.safeParse({ ...input, currency: "GTQ", calculationType: "percentage", value: 5 }).success, false)
    }
})

test("snapshot reader retains full pallet audit and optional term; old quotes are not inferred as EXW", () => {
    const { quoteLineSchema } = loader()("src/feature/quote/schema/quote.schema.ts")
    const input = quote(); const parsed = quoteLineSchema.parse(input)
    assert.deepEqual(parsed.breakdown.palletCosts, input.breakdown.palletCosts)
    assert.equal(parsed.palletCostTotal, 385.6584); assert.equal(parsed.breakdown.deliveryTerm, "delivered")
    delete input.palletCostTotal; delete input.breakdown.deliveryTerm; delete input.breakdown.palletCosts
    const old = quoteLineSchema.parse(input)
    assert.equal(old.palletCostTotal, undefined); assert.equal(old.breakdown.deliveryTerm, undefined); assert.equal(old.breakdown.palletCosts, undefined)
    assert.equal(quoteLineSchema.parse({ ...input, palletCostTotal: null }).palletCostTotal, null)
    assert.equal(old.totalCost, input.totalCost)
})

test("grouped amounts include distribution between manufacturing and sales once, independent of percentages", () => {
    const { groupProcessingCosts } = loader()("src/feature/quote/util/processingCostGroups.ts")
    const data = quote(); const before = structuredClone(data)
    const groups = groupProcessingCosts(data.breakdown)
    assert.deepEqual(groups.map(({ type, subtotal }) => [type, subtotal]), [["manufacturing",54.2972],["distribution",385.6584],["sales",23.745],["other",56.6521]])
    assert.equal(groups[1].entries.length, 3)
    assert.equal(groups[1].entries[0].kind, "per_pallet")
    assert.deepEqual(groupProcessingCosts(quote("exw").breakdown).map(group => group.type), ["manufacturing","sales","other"])
    assert.deepEqual(data, before)
})

test("staff quote input and SKU response retain delivery choice; default for an old SKU is EXW", () => {
    const schemas = loader()("src/feature/quote/schema/quote.schema.ts")
    assert.equal(schemas.calculateQuoteSchema.parse({ productVariantId: 1, requestedPallets: 1, deliveryTerm: "delivered" }).deliveryTerm, "delivered")
    assert.equal(schemas.calculateQuoteSchema.safeParse({ productVariantId: 1, requestedPallets: 1, deliveryTerm: "other" }).success, false)
    const { responseProductVariantSchema, createProductVariantSchema } = loader()("src/feature/product/schema/productVariant.schema.ts")
    const variant = { id: 1, productId: 1, presentationId: 1, skuCode: "S-1", boxesPerPallet: 10, bagsPerBox: 100, unitsPerIntermediatePackage: null, usesPalletKit: false, isActive: true, createdAt: "2026-11-30", updatedAt: "2026-11-30" }
    assert.equal(responseProductVariantSchema.parse(variant).defaultDeliveryTerm, "exw")
    assert.equal(responseProductVariantSchema.parse({ ...variant, defaultDeliveryTerm: "delivered" }).defaultDeliveryTerm, "delivered")
    assert.equal(createProductVariantSchema.parse({ ...variant, defaultDeliveryTerm: "delivered", unitsPerIntermediatePackage: undefined }).defaultDeliveryTerm, "delivered")
})

test("catalog input keeps the selected term and supports old input without it", () => {
    const { catalogInputSchema } = loader()("src/feature/customQuote/schema/catalogQuote.schema.ts")
    const input = { categoryId: 1, subCategoryId: 1, configurationId: 1, ingredientType: "fruit", requestedPallets: 1, rawMaterialMix: [{ rawMaterialId: 1, percentage: 100 }] }
    assert.equal(catalogInputSchema.safeParse(input).success, true)
    assert.equal(catalogInputSchema.parse({ ...input, deliveryTerm: "delivered" }).deliveryTerm, "delivered")
})

test("representative reader exposes the commercial condition and removes all pallet costs and totals", () => {
    const { representativeQuoteLineSchema } = loader()("src/feature/quote/schema/quote.schema.ts")
    const parsed = representativeQuoteLineSchema.parse(quote())
    assert.equal(parsed.breakdown.deliveryTerm, "delivered")
    assert.doesNotMatch(JSON.stringify(parsed), /CD-00|distribution|palletCost|385.6584|1627.3527|valueGtq/)
})

for (const language of ["es", "en"]) {
    test(`pallet groups, conversions and EXW notice render in ${language}`, async () => {
        const i18n = createInstance(); await i18n.init({ lng: language, resources: { [language]: { translation: require(`../src/shared/i18n/locales/${language}/translation.json`) } }, interpolation: { escapeValue: false } })
        const load = loader({ "react-i18next": { useTranslation: () => ({ t: i18n.t.bind(i18n), i18n }) } })
        const { QuoteResultCard } = load("src/feature/quote/component/quoteResultCard.component.tsx")
        const html = renderToStaticMarkup(React.createElement(QuoteResultCard, { result: quote(), isPending: false }))
        assert.ok(html.indexOf(i18n.t("processingCost.form.costTypeOptions.manufacturing")) < html.indexOf(i18n.t("processingCost.form.costTypeOptions.distribution")))
        assert.ok(html.indexOf(i18n.t("processingCost.form.costTypeOptions.distribution")) < html.indexOf(i18n.t("processingCost.form.costTypeOptions.sales")))
        assert.ok(html.includes("CD-004 · Synthetic CD-004")); assert.ok(html.includes("106.65198205")); assert.ok(html.includes("7.8")); assert.ok(html.includes("$385.66"))
        const exw = renderToStaticMarkup(React.createElement(QuoteResultCard, { result: quote("exw"), isPending: false }))
        assert.ok(exw.includes(i18n.t("quote.deliveryTerm.exwNote"))); assert.ok(!exw.includes("CD-004"))
        const { representativeQuoteLineSchema } = load("src/feature/quote/schema/quote.schema.ts")
        const rep = renderToStaticMarkup(React.createElement(QuoteResultCard, { result: representativeQuoteLineSchema.parse(quote()), isPending: false }))
        assert.ok(rep.includes(i18n.t("quote.deliveryTerm.options.delivered")))
        assert.doesNotMatch(rep, /CD-00|385.66|106.65198205|7.8/)
    })

    test(`history displays the new type and per-pallet unit in ${language}`, async () => {
        const i18n = createInstance(); await i18n.init({ lng: language, resources: { [language]: { translation: require(`../src/shared/i18n/locales/${language}/translation.json`) } }, interpolation: { escapeValue: false } })
        const revision = { id: 1, processingCostId: 4, revision: 2, before: { ...snapshot, calculationType: "per_weight", costType: "other" }, after: snapshot, createdById: 42, createdBy: { id: 42, name: "Synthetic manager" }, createdAt: "2026-11-30T14:00:00Z", reason: "Synthetic rate change" }
        const load = loader({ "react-i18next": { useTranslation: () => ({ t: i18n.t.bind(i18n), i18n }) }, "@tanstack/react-query": { useQuery: () => ({ data: [revision] }) } })
        const { processingCostRevisionSchema } = load("src/feature/processingCost/schema/processingCost.schema.ts")
        assert.deepEqual(processingCostRevisionSchema.parse(revision), revision)
        const { ProcessingCostHistory } = load("src/feature/processingCost/component/processingCostHistory.component.tsx")
        const html = renderToStaticMarkup(React.createElement(ProcessingCostHistory, { processingCostId: 4 }))
        assert.ok(html.includes("831.88546000 / Pallet"))
        assert.ok(html.includes(i18n.t("processingCost.form.costTypeOptions.distribution")))
        assert.ok(html.includes(i18n.t("processingCost.form.calculationTypeOptions.per_pallet")))
    })

    test(`delivery selector has only EXW and delivered options in ${language}`, async () => {
        const i18n = createInstance(); await i18n.init({ lng: language, resources: { [language]: { translation: require(`../src/shared/i18n/locales/${language}/translation.json`) } }, interpolation: { escapeValue: false } })
        const { DeliveryTermSelect } = loader({ "react-i18next": { useTranslation: () => ({ t: i18n.t.bind(i18n), i18n }) } })("src/feature/quote/component/deliveryTermSelect.component.tsx")
        const html = renderToStaticMarkup(React.createElement(DeliveryTermSelect, { value: "delivered", onChange: () => {} }))
        assert.ok(html.includes('value="delivered" selected=""'))
        assert.ok(html.includes(i18n.t("quote.deliveryTerm.label")))
        assert.equal((html.match(/<option/g) ?? []).length, 2)
    })
}
