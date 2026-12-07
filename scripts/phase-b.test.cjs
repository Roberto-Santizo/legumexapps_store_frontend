const { test } = require("node:test")
const assert = require("node:assert/strict")
const fs = require("node:fs")
const path = require("node:path")
const vm = require("node:vm")
const ts = require("typescript")
function loader(overrides = {}) {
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
const load = loader(), prefix = "src/feature/rawMaterialTransformation/"
const { parseClipboardTable, parseSheetNumber } = load("src/shared/utils/clipboardTable.ts")
const { pasteLinePositions, pasteTemplatePositions } = load(prefix + "util/laborClipboard.ts")
test("clipboard parses CRLF, tabs, trims cells and removes blank rows", () => {
    assert.deepEqual(parseClipboardTable("Código\tPuesto\r\n A001\t Cortador \r\n\t\r\n\n"), [["Código", "Puesto"], ["A001", "Cortador"]])
})
test("sheet numbers support Q/$ and US grouping, reject malformed/empty/nonfinite values", () => {
    for (const [text, number] of [["2,921.90", 2921.9], ["Q2,921.90", 2921.9], ["2921.9", 2921.9], ["$0.17", .17], [" Q 2,921.90 ", 2921.9], ["0", 0], ["-1.25", -1.25]]) assert.equal(parseSheetNumber(text), number)
    for (const text of ["", " ", "Q", "2,92.1", "1,2,3", "1.2.3", "1e3", "NaN", "Infinity", "0x20", "$Q12", "2921,90"]) assert.equal(parseSheetNumber(text), null, text)
})
test("line paste skips header/invalid rows, keeps repeated codes for existing validation and reports row reasons", () => {
    const result = pasteLinePositions("Código\tPuesto\r\na001\tCortador\r\nA001\tOtro\r\n@002\tInválido\r\nA003\t\r\nA004\tPuesto\tExtra", 500)
    assert.deepEqual(result.positions, [{ code: "A001", jobTitle: "Cortador" }, { code: "A001", jobTitle: "Otro" }])
    assert.deepEqual(result.issues.map(row => row.reason), ["header", "code", "jobTitle", "columns"])
    assert.equal(pasteLinePositions("A001\tUno\nA002\tDos", 1).issues[0].reason, "limit")
    const { laborLineSchema } = load(prefix + "schema/laborTemplate.schema.ts")
    assert.equal(laborLineSchema.safeParse({ code: "LINE", displayName: "Line", plantName: "Plant", shift: "AM", revision: 0, isActive: true, positions: result.positions }).success, false)
})
const original = { code: "A001", jobTitle: "Before", salaryMonthlyGtq: 1, bonusMonthlyGtq: 2, isActive: false, applicableBenefitCodes: ["ONE"] }
test("template paste upserts by code and preserves existing inclusion/benefits; new positions receive all benefits", () => {
    const result = pasteTemplatePositions("Código\tPuesto\tSueldo\tBono\r\na001\tUpdated\tQ2,921.90\t$0.17\r\nA002\tNew\t100\t0", [original], ["ONE", "TWO"])
    assert.deepEqual(result.positions[0], { ...original, jobTitle: "Updated", salaryMonthlyGtq: 2921.9, bonusMonthlyGtq: .17 })
    assert.deepEqual(result.positions[1], { code: "A002", jobTitle: "New", salaryMonthlyGtq: 100, bonusMonthlyGtq: 0, isActive: true, applicableBenefitCodes: ["ONE", "TWO"] })
    assert.deepEqual([result.added, result.updated], [1, 1]); assert.equal(original.salaryMonthlyGtq, 1)
})
test("invalid salary/bonus stays invalid instead of becoming zero; rows remain editable", () => {
    const result = pasteTemplatePositions("A001\tInvalid\tbad\t\nA002\tNegative\t-1\t0.123", [original], ["ONE"])
    assert.ok(Number.isNaN(result.positions[0].salaryMonthlyGtq)); assert.ok(Number.isNaN(result.positions[0].bonusMonthlyGtq))
    assert.deepEqual(result.issues.map(row => row.reason), ["salary", "bonus", "salary", "bonus"])
    assert.equal(result.positions.length, 2)
    const { laborTemplateFormSchema } = load(prefix + "schema/laborTemplate.schema.ts")
    assert.equal(laborTemplateFormSchema.shape.positions.safeParse(result.positions).success, false)
})
test("invalid pasted amounts render as marked fields before the first submit", () => {
    const React = require("react"), { renderToStaticMarkup } = require("react-dom/server"), { useForm } = require("react-hook-form")
    const { LaborPositionsTable } = loader({ "@/shared/hook/useConfirm": { useConfirm: () => async () => true }, "react-i18next": { useTranslation: () => ({ t: key => key, i18n: { language: "es" } }) } })(prefix + "component/laborPositionsTable.component.tsx")
    function Fixture() {
        const form = useForm({ defaultValues: { benefits: [], positions: [{ ...original, salaryMonthlyGtq: Number.NaN, bonusMonthlyGtq: -1 }] } })
        return React.createElement(LaborPositionsTable, { form, lineName: "LINE" })
    }
    const html = renderToStaticMarkup(React.createElement(Fixture))
    assert.equal((html.match(/aria-invalid="true"/g) ?? []).length, 2)
    assert.match(html, /border-danger-border/)
})
const sourceTemplate = { code: "OLD", displayName: "Original", lineCode: "LINE", shift: "PM", isActive: true, effectiveFrom: "2020-01-01", changeReason: "Saved reason", expectedVersion: 9,
    daysPerYear: 365, weeklyHours: 44, benefits: [{ code: "ONE", displayName: "Benefit", percentage: 10, basis: "salary", isActive: true }], positions: [{ ...original, isActive: true }],
    resourceType: "labor", energy: { powerKw: 2, energyRateGtqPerKwh: 3 }, depreciation: { category: "machinery_vehicles", assetCostGtq: 10000, residualValueGtq: 0, annualRatePercent: 20, hoursPerYear: 2000 } }
test("template copy resets identity/reason/version/date and preserves labor/equipment inputs without mutating source", () => {
    const { copyLaborTemplate } = load(prefix + "util/productionCopies.ts")
    const copy = copyLaborTemplate(sourceTemplate, " (copy)")
    assert.equal(copy.code, ""); assert.equal(copy.displayName, "Original (copy)"); assert.equal(copy.expectedVersion, 0); assert.equal(copy.changeReason, "")
    assert.equal(copy.effectiveFrom, load("src/shared/format/businessDate.ts").businessIsoDate())
    for (const key of ["lineCode", "shift", "daysPerYear", "weeklyHours", "benefits", "positions", "resourceType", "energy", "depreciation"]) assert.deepEqual(copy[key], sourceTemplate[key])
    copy.positions[0].salaryMonthlyGtq = 999
    assert.equal(sourceTemplate.positions[0].salaryMonthlyGtq, 1)
    const equipment = copyLaborTemplate({ ...sourceTemplate, resourceType: "equipment", positions: [] }, " (copy)")
    assert.equal(equipment.resourceType, "equipment"); assert.deepEqual(equipment.positions, [])
})
test("route copy keeps stage references but strips IDs, revisions and source-specific capacities", () => {
    const { copyOperationConfiguration } = load(prefix + "util/productionCopies.ts")
    const copy = copyOperationConfiguration({ id: 4, revision: 9, displayName: "Route", sourceCode: "RAW", sourceName: "Raw", targetCode: "FROZEN", targetName: "Frozen", targetState: "frozen", isActive: true,
        stages: [{ stage: "washing", templateId: 3, conversionPercentage: 80, capacityId: 1, capacityRevision: 9, capacityLbPerHour: 2000, inputState: "washed" }] }, " (copy)")
    assert.deepEqual(copy, { displayName: "Route (copy)", sourceCode: "RAW", sourceName: "Raw", targetCode: "FROZEN", targetName: "Frozen", targetState: "frozen", isActive: true, expectedVersion: 0, stages: [{ stage: "washing", templateId: 3, conversionPercentage: 80 }] })
})
test("copy names fit schema limits while retaining the localized suffix", () => {
    const { copyName } = load("src/shared/utils/copyName.ts")
    for (const max of [120, 160]) for (const suffix of [" (copia)", " (copy)"]) { const name = copyName("x".repeat(max), suffix, max); assert.equal(name.length, max); assert.ok(name.endsWith(suffix)) }
})
test("product form only requires selected SKU codes and rejects repeated codes ignoring whitespace/case", () => {
    const { duplicateProductFormSchema } = load("src/feature/product/schema/productDuplication.schema.ts")
    const values = { displayName: "Copy", clientId: 1, subCategoryId: 2, variants: [{ fromVariantId: 4, selected: false, skuCode: "" }] }
    assert.ok(duplicateProductFormSchema.safeParse(values).success)
    values.variants[0].selected = true; assert.equal(duplicateProductFormSchema.safeParse(values).success, false)
    values.variants[0].skuCode = "NEW"; assert.ok(duplicateProductFormSchema.safeParse(values).success)
    values.variants.push({ fromVariantId: 5, selected: true, skuCode: " new " }); assert.equal(duplicateProductFormSchema.safeParse(values).success, false)
    assert.equal(duplicateProductFormSchema.safeParse({ ...values, displayName: "x".repeat(121) }).success, false)
})
test("duplication APIs use the two new endpoints and validate the normal mutation envelopes", async () => {
    const calls = [], stamp = { isActive: true, createdAt: "2026-11-29", updatedAt: "2026-11-29" }
    const product = { ...stamp, id: 10, subCategoryId: 2, clientId: 1, displayName: "Copy", urlSlug: "copy", isOrganic: true, additionalCostPerUnit: "0.1257", imageUrl: null, translations: [] }
    const variant = { ...stamp, id: 20, skuCode: "NEW", productId: 10, presentationId: 3, boxesPerPallet: 100, bagsPerBox: 6, unitsPerIntermediatePackage: 2, usesPalletKit: false, defaultFulfillmentRoute: "warehouse" }
    const loadApi = loader({ "@/shared/api/api": { __esModule: true, default: { post: async (url, body) => { calls.push([url, body]); return { data: { message: "Created", data: url.startsWith("/products/") ? product : variant } } } } }, "@/shared/api/handleApiError": { handleApiError: error => { throw error } }, "@/shared/api/bulkImport.api": {} })
    const input = { displayName: "Copy", clientId: 1, subCategoryId: 2, variants: [] }
    assert.equal((await loadApi("src/feature/product/api/product.api.ts").duplicateProductAPI(1, input)).data.imageUrl, null)
    assert.equal((await loadApi("src/feature/product/api/productVariant.api.ts").duplicateProductVariantAPI(4, { skuCode: "NEW", presentationId: 3 })).data.id, 20)
    assert.deepEqual(calls, [["/products/1/duplicate", input], ["/product-variants/4/duplicate", { skuCode: "NEW", presentationId: 3 }]])
})
