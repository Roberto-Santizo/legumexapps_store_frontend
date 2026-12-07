const { test } = require("node:test")
const assert = require("node:assert/strict")
const fs = require("node:fs")
const vm = require("node:vm")
const ts = require("typescript")

// Reglas de captura de costos acordadas con el dueño (2026-11-30): mismas que valida el backend.
function load(file, resolve) {
    const exports = {}
    const code = ts.transpileModule(fs.readFileSync(file, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, esModuleInterop: true } }).outputText
    vm.runInNewContext(code, { exports, require: resolve, Math }, { filename: file })
    return exports
}
const zod = () => require("zod")
const costPrecision = load("src/shared/schema/costPrecision.ts", zod)
const baseCatalog = load("src/shared/schema/baseCatalog.schema.ts", zod)
const rateConstants = load("src/feature/rawMaterialTransformation/constant/exchangeRate.constant.ts", () => { throw Error("Constants must not load dependencies") })
const processingCost = load("src/feature/processingCost/schema/processingCost.schema.ts", name => {
    if (name === "zod") return require("zod")
    if (name === "@/shared/schema/costPrecision") return costPrecision
    if (name === "@/shared/schema/baseCatalog.schema") return baseCatalog
    if (name === "../constant/processingCost.constant") return load("src/feature/processingCost/constant/processingCost.constant.ts", () => { throw Error("no deps") })
    throw new Error(`Unexpected dependency: ${name}`)
})
const operation = load("src/feature/rawMaterialTransformation/schema/transformationOperation.schema.ts", name => {
    if (name === "zod") return require("zod")
    if (name === "@/feature/rawMaterialTransformation/constant/exchangeRate.constant") return rateConstants
    if (name === "@/shared/schema/costPrecision") return costPrecision
    throw new Error(`Unexpected dependency: ${name}`)
})

test("catalog costs keep up to 12 decimals and reject more instead of rounding to zero", () => {
    for (const value of [0.00004, 0.000000000001, 0.18521076, 0.226686851649]) assert.equal(costPrecision.costAmountSchema.safeParse(value).success, true, String(value))
    const tooPrecise = costPrecision.costAmountSchema.safeParse(0.0000000000001)
    assert.equal(tooPrecise.success, false)
    assert.equal(tooPrecise.error.issues[0].message, "errors.zod.maxDecimals12")
})

test("a per-pallet cost can only be a distribution cost", () => {
    const pallet = { displayName: "In & Out", value: 831.88546, calculationType: "per_pallet", currency: "GTQ" }
    assert.equal(processingCost.createProcessingCostSchema.safeParse({ ...pallet, costType: "distribution" }).success, true)
    const wrong = processingCost.createProcessingCostSchema.safeParse({ ...pallet, costType: "manufacturing" })
    assert.equal(wrong.success, false)
    assert.equal(wrong.error.issues[0].message, "processingCost.form.palletDistributionOnly")
    assert.equal(processingCost.updateProcessingCostSchema.safeParse({ ...pallet, costType: "sales" }).success, false)
})

test("exchange rate must be 7–9 with at most 6 decimals (78 instead of 7.8 is rejected)", () => {
    const base = { rateDate: "2026-11-30", source: "Banguat", expectedVersion: 1 }
    for (const gtqPerUsd of [78, 0.78, 6.99, 9.01]) {
        const result = operation.operationRateSchema.safeParse({ ...base, gtqPerUsd })
        assert.equal(result.success, false, String(gtqPerUsd))
        assert.equal(result.error.issues[0].message, "transformationOperation.rateRange")
    }
    for (const gtqPerUsd of [7, 7.65, 7.8, 9, 7.123456]) assert.equal(operation.operationRateSchema.safeParse({ ...base, gtqPerUsd }).success, true, String(gtqPerUsd))
    assert.equal(operation.operationRateSchema.safeParse({ ...base, gtqPerUsd: 7.1234567 }).error.issues[0].message, "transformationOperation.rateDecimals")
    // La respuesta no se limita al rango: una tasa guardada siempre se puede mostrar.
    assert.equal(operation.operationRateResultSchema.safeParse({ ...base, gtqPerUsd: 9.5, revision: 1 }).success, true)
})

test("a change above 3% asks for confirmation; exactly 3% does not", () => {
    // Frontera del hallazgo M1 de Codex: 3.00000014 % debe pedir confirmación igual que el servidor.
    assert.equal(rateConstants.rateChangeNeedsConfirmation(7.000033, 7.210034), true)
    assert.equal(rateConstants.rateChangeNeedsConfirmation(7.8, 7.08), true)
    assert.equal(rateConstants.rateChangeNeedsConfirmation(7.8, 7.7), false)
    assert.equal(rateConstants.rateChangeNeedsConfirmation(7.8, 8.034), false)
    assert.equal(rateConstants.rateChangeNeedsConfirmation(7.8, 8.0341), true)
})

const exact = load("src/shared/form/parseExactNumber.ts", () => { throw Error("no deps") })

test("typed numbers that JavaScript cannot keep exactly become NaN instead of being cut (A4)", () => {
    assert.ok(Number.isNaN(exact.parseExactNumber("99999.123456789012")))
    assert.ok(Number.isNaN(exact.parseExactNumber("999999.000000000001")))
    assert.ok(Number.isNaN(exact.parseExactNumber("1000.00000000000001")))
    // Un valor exacto de 16 cifras (costo calculado por una transformación) se acepta.
    assert.equal(exact.parseExactNumber("3333.333333333333"), 3333.333333333333)
    // R3: React Hook Form pasa números al cargar/resetear un formulario: se devuelven tal cual, sin excepción.
    assert.equal(exact.parseExactNumber(0.12345), 0.12345)
    assert.ok(Number.isNaN(exact.toExactNumberOrNaN("")))
    assert.equal(exact.toExactNumberOrNaN(12.5), 12.5)
    assert.equal(exact.parseExactNumber("0.226686851649"), 0.226686851649)
    assert.equal(exact.parseExactNumber("7.80"), 7.8)
    assert.equal(exact.parseExactNumber("0.000040000000"), 0.00004)
    assert.equal(exact.parseExactNumber("1000000"), 1000000)
    // Y el esquema lo rechaza: nunca llega un número alterado al servidor.
    assert.equal(costPrecision.costAmountSchema.safeParse(exact.parseExactNumber("99999.123456789012")).success, false)
})

test("each audited field rejects the extra decimal its column would drop (A1-A3)", () => {
    const cases = [[2, 100, 0.12, 0.123], [4, 100, 45.1234, 45.12345], [4, 1e9, 0.1235, 0.12345], [8, 1e6, 0.12345678, 0.123456789], [12, 999999, 0.000000000001, 0.0000000000001]]
    for (const [scale, max, ok, tooPrecise] of cases) {
        const schema = costPrecision.decimalInputSchema({ scale, max, positive: true })
        assert.equal(schema.safeParse(ok).success, true, `${scale}: ${ok}`)
        const result = schema.safeParse(tooPrecise)
        assert.equal(result.success, false, `${scale}: ${tooPrecise}`)
        assert.equal(result.error.issues[0].message, `errors.zod.maxDecimals${scale}`)
    }
})

test("R4: a number that is not exactly a value with the column's decimals is rejected (frontend = backend)", () => {
    const { costAmountSchema } = load("src/shared/schema/costPrecision.ts", name => require(name))
    for (const value of [1000 + 0.1 + 0.2, 0.30000000000000004, 0.12345678901200001]) assert.equal(costAmountSchema.safeParse(value).success, false, String(value))
    for (const value of [Number("1234.123456789012"), Number("0.000000000001"), 3333.333333333333]) assert.equal(costAmountSchema.safeParse(value).success, true, String(value))
})
