import { fitsScale } from "@/shared/schema/costPrecision"
import z from "zod"
import { DEPRECIATION_CATEGORIES, MAX_HOURS_PER_YEAR, TEMPLATE_RESOURCE_TYPES } from "../constant/depreciation.constant"

const code = z.string().trim().toUpperCase().min(1).max(60).regex(/^[A-Z0-9_-]+$/)
const name = z.string().trim().min(1).max(160)
const amount = z.number().finite().min(0).max(1_000_000).multipleOf(0.01).refine(value => fitsScale(value, 2), { message: "errors.zod.tooManyDigits" })

const laborBenefitSchema = z.object({ code, displayName: name, percentage: z.number().finite().min(0).max(100), basis: z.enum(["salary", "salary_plus_bonus"]), isActive: z.boolean() })
const laborLinePositionSchema = z.object({ code, jobTitle: name })
export const laborLineSchema = z.object({ code, displayName: name, plantName: name, shift: z.enum(["AM", "PM"]), isActive: z.boolean(), positions: z.array(laborLinePositionSchema).min(1).max(500), revision: z.number().int().nonnegative() })
    .refine(line => new Set(line.positions.map(position => position.code)).size === line.positions.length, { path: ["positions"], message: "Duplicate positions" })
const laborPositionSchema = laborLinePositionSchema.extend({ salaryMonthlyGtq: amount, bonusMonthlyGtq: amount, isActive: z.boolean(), applicableBenefitCodes: z.array(code).max(20) })
const laborCalculationBase = z.object({
    calendarMode: z.enum(["current_year", "excel_reference"]).optional(),
    daysPerYear: z.number().int().min(1).max(366), weeklyHours: z.number().finite().gt(0).max(168).multipleOf(0.0001).refine(value => fitsScale(value, 4), { message: "errors.zod.tooManyDigits" }),
    // Una plantilla de Equipo no tiene puestos: la exigencia depende del uso (ver abajo).
    benefits: z.array(laborBenefitSchema).max(20), positions: z.array(laborPositionSchema).max(500),
})
type LaborCalculationShape = z.infer<typeof laborCalculationBase>
function refineCalculation(value: LaborCalculationShape, ctx: z.RefinementCtx) {
    const benefits = value.benefits.map(item => item.code)
    const positions = value.positions.map(item => item.code)
    if (new Set(benefits).size !== benefits.length) ctx.addIssue({ code: "custom", path: ["benefits"], message: "Duplicate benefits" })
    if (new Set(positions).size !== positions.length) ctx.addIssue({ code: "custom", path: ["positions"], message: "Duplicate positions" })
    value.positions.forEach((position, index) => {
        if (new Set(position.applicableBenefitCodes).size !== position.applicableBenefitCodes.length || position.applicableBenefitCodes.some(item => !benefits.includes(item))) {
            ctx.addIssue({ code: "custom", path: ["positions", index, "applicableBenefitCodes"], message: "Invalid benefits" })
        }
    })
}
function requireIncludedPosition(value: LaborCalculationShape, ctx: z.RefinementCtx) {
    if (!value.positions.some(position => position.isActive)) ctx.addIssue({ code: "custom", path: ["positions"], message: "No included positions" })
}
// Vista previa de mano de obra (Recurso Humano): exige al menos un puesto incluido.
export const laborCalculationInputSchema = laborCalculationBase.superRefine((value, ctx) => {
    refineCalculation(value, ctx)
    requireIncludedPosition(value, ctx)
})
// Energía del equipo que opera la cuadrilla (túnel): ambos campos vacíos = sin energía (se envía null).
// Vacío = undefined (toOptionalNumber). NaN NO es vacío: es un número escrito con más dígitos de los que se
// conservan exactos (parseExactNumber) y debe marcarse como error, nunca descartarse como "sin energía".
const blank = (value: number | undefined) => value === undefined
const energySchema = z.object({ powerKw: z.number().optional(), energyRateGtqPerKwh: z.number().optional() }).nullable()
    .refine(value => !value || (blank(value.powerKw) && blank(value.energyRateGtqPerKwh))
        || (Number.isFinite(value.powerKw) && value.powerKw! > 0 && value.powerKw! <= 1_000_000 && Number.isFinite(value.energyRateGtqPerKwh) && value.energyRateGtqPerKwh! >= 0 && value.energyRateGtqPerKwh! <= 1_000_000
            // Mismas escalas que las columnas: kW DECIMAL(14,4), Q/kWh DECIMAL(16,8).
            && decimals(value.powerKw!, 4) && decimals(value.energyRateGtqPerKwh!, 8)))
function decimals(value: number, places: number) { return Math.abs(value * 10 ** places - Math.round(value * 10 ** places)) < 1e-6 }
// Depreciación del equipo. Categoría "No aplica" (vacía) y ningún dato capturado = sin depreciación (se envía null).
// Un 0 (valor por defecto) NO cuenta como capturado; NaN sí (número con más dígitos de los exactos → error).
// "Todo o nada" solo con categoría elegida; "No aplica" con montos capturados se rechaza (borrar o elegir categoría).
export const depreciationCaptured = (value: number | undefined) => !blank(value) && value !== 0
const DEPRECIATION_NUMBER_FIELDS = ["assetCostGtq", "residualValueGtq", "annualRatePercent", "hoursPerYear"] as const
const depreciationSchema = z.object({
    category: z.string().optional(), assetCostGtq: z.number().optional(), residualValueGtq: z.number().optional(),
    annualRatePercent: z.number().optional(), hoursPerYear: z.number().optional(),
}).nullable().superRefine((value, ctx) => {
    if (!value) return
    const issue = (path: string, message: string) => ctx.addIssue({ code: "custom", path: [path], message })
    if (!value.category) {
        if (DEPRECIATION_NUMBER_FIELDS.some(field => depreciationCaptured(value[field]))) issue("category", "laborTemplate.depreciationCategoryRequired")
        return
    }
    if (!DEPRECIATION_CATEGORIES.some(item => item.code === value.category)) issue("category", "laborTemplate.invalidValue")
    const missing = DEPRECIATION_NUMBER_FIELDS.filter(field => blank(value[field]))
    missing.forEach(field => issue(field, "laborTemplate.depreciationFieldRequired"))
    const { assetCostGtq: cost, residualValueGtq: residual, annualRatePercent: rate, hoursPerYear: hours } = value
    if (!blank(cost) && !(Number.isFinite(cost) && cost! > 0 && cost! <= 1_000_000_000 && decimals(cost!, 2))) issue("assetCostGtq", "laborTemplate.invalidValue")
    if (!blank(residual) && !(Number.isFinite(residual) && residual! >= 0 && decimals(residual!, 2))) issue("residualValueGtq", "laborTemplate.invalidValue")
    else if (!blank(residual) && Number.isFinite(cost) && residual! > cost!) issue("residualValueGtq", "laborTemplate.depreciationResidualAboveCost")
    if (!blank(rate) && !(Number.isFinite(rate) && rate! > 0 && rate! <= 100 && decimals(rate!, 4))) issue("annualRatePercent", "laborTemplate.invalidValue")
    if (!blank(hours) && !(Number.isFinite(hours) && hours! > 0 && hours! <= MAX_HOURS_PER_YEAR && decimals(hours!, 2))) issue("hoursPerYear", "laborTemplate.invalidValue")
})
export const laborTemplateFormSchema = laborCalculationBase.safeExtend({
    // Formulario manual: solo turno; lineCode queda para plantillas de la carga masiva o creadas desde Líneas.
    code, displayName: name, lineCode: z.string().optional(), shift: z.enum(["AM", "PM"]), isActive: z.boolean(), effectiveFrom: z.iso.date(),
    changeReason: z.string().trim().min(3).max(500), expectedVersion: z.number().int().nonnegative(),
    energy: energySchema.optional(),
    // Tipo de recurso de la hoja técnica: Recurso Humano (con puestos) o Equipo (sin puestos).
    resourceType: z.enum(TEMPLATE_RESOURCE_TYPES).optional(),
    depreciation: depreciationSchema.optional(),
}).superRefine((value, ctx) => {
    refineCalculation(value, ctx)
    if ((value.resourceType ?? "labor") === "labor") requireIncludedPosition(value, ctx)
    else if (value.positions.length) ctx.addIssue({ code: "custom", path: ["positions"], message: "Equipment and energy have no positions" })
})
const section = z.object({ monthlyGtq: z.number(), annualGtq: z.number(), weeklyGtq: z.number(), hourlyGtq: z.number() })
export const laborCalculationResultSchema = z.object({
    calendarYear: z.number().int().nullable().optional(), daysPerYear: z.number().int().optional(),
    formulaVersion: z.number(), includedPositions: z.number(), weeksPerYear: z.number(),
    salary: section, benefits: section, bonus: section, total: section,
    positions: z.array(z.object({ code: z.string(), benefitsMonthlyGtq: z.number(), totalMonthlyGtq: z.number() })),
})
export const laborTemplateDetailSchema = laborTemplateFormSchema.safeExtend({
    // La línea propia de una plantilla de Equipo no tiene puestos.
    id: z.number(), revision: z.number(), line: z.object({ code, displayName: name, plantName: name, shift: z.enum(["AM", "PM"]) }).loose(), calculation: laborCalculationResultSchema,
    createdByUserId: z.number(), savedAt: z.string(),
    // Transformaciones que usan esta plantilla: guardar una revisión nueva las recalcula.
    transformationCount: z.number().int().nonnegative().optional(),
    // Rutas activas y rendimientos que la usan: su código y nombre se ven en todos ellos.
    routeCount: z.number().int().nonnegative().optional(), capacityCount: z.number().int().nonnegative().optional(),
})
export const laborTemplateListSchema = z.object({ id: z.number(), code: z.string(), displayName: z.string(), lineCode: z.string(), lineName: z.string(), shift: z.enum(["AM", "PM"]),
    isActive: z.boolean(), revision: z.number(), hourlyCostGtq: z.number(), energyHourlyCostGtq: z.number().nullable().optional(),
    resourceType: z.enum(TEMPLATE_RESOURCE_TYPES).catch("labor"), depreciationHourlyCostGtq: z.number().nullable().optional(), includedPositions: z.number(), effectiveFrom: z.string(), updatedAt: z.string() })
export const laborReferenceSchema = z.object({
    plantName: z.string(), lines: z.array(laborLineSchema),
    settings: z.object({ daysPerYear: z.number(), weeklyHours: z.number(), benefits: z.array(laborBenefitSchema) }),
    example: z.object({ code: z.string(), displayName: z.string(), lineCode: z.string(), positions: z.array(laborPositionSchema), expectedHourlyCostGtq: z.number() }),
})
export const laborRevisionSchema = z.object({ revision: z.number(), effectiveFrom: z.string(), changeReason: z.string(), createdByUserId: z.number(), createdAt: z.string() })

export type LaborTemplateValues = z.infer<typeof laborTemplateFormSchema>
export type LaborCalculationResult = z.infer<typeof laborCalculationResultSchema>
export type LaborTemplateDetail = z.infer<typeof laborTemplateDetailSchema>
export type LaborTemplateListItem = z.infer<typeof laborTemplateListSchema>
export type LaborLine = z.infer<typeof laborLineSchema>
export type LaborReference = z.infer<typeof laborReferenceSchema>
