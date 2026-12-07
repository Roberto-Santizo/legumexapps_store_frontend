import { z } from "zod"
import { costAmountSchema } from "@/shared/schema/costPrecision"
import { baseCatalogSchema } from "@/shared/schema/baseCatalog.schema"
import { PROCESSING_COST_TYPES } from "../constant/processingCost.constant"

// "percentage" se aplica al final, sobre el subtotal (materia prima + costos por peso + empaques +
// materiales de palet; distribución por pallet y transporte quedan fuera). "per_weight" es un monto por libra.
const processingCostCalculationTypeEnum = z.enum(["per_weight", "percentage", "per_pallet"])
// GTQ para costos por libra o pallet (hoja técnica en quetzales); la cotización convierte con la tasa
// compartida GTQ por USD de Transformación. Mismo contrato que el backend.
const processingCostCurrencyEnum = z.enum(["USD", "GTQ"])

const processingCostTypeEnum = z.enum(PROCESSING_COST_TYPES)

// Mismo tope que MAX_PERCENTAGE_VALUE del backend; se mantiene sincronizado a mano.
const MAX_PERCENTAGE_VALUE = 100

// Código de la hoja técnica (CF-001). Vacío = sin código; el backend lo pasa a mayúsculas y a null.
const codeSchema = z.string().trim().max(20).regex(/^([A-Za-z0-9][A-Za-z0-9-]*)?$/, "processingCost.form.codeInvalid")

const processingCostTranslationInputSchema = z.object({
    displayName: z.string().trim().max(120).transform(value => value || undefined).optional(),
})

const processingCostShape = {
    displayName: z.string().trim().min(1).max(120),
    value: costAmountSchema,
    calculationType: processingCostCalculationTypeEnum,
    currency: processingCostCurrencyEnum.optional(),
    code: codeSchema.optional(),
    costType: processingCostTypeEnum.optional(),
    reason: z.string().trim().max(500).optional(),
    translations: z.object({ en: processingCostTranslationInputSchema.optional() }).optional(),
}

function refinePercentageBound(data: { value: number; calculationType: string }): boolean {
    return data.calculationType !== "percentage" || data.value <= MAX_PERCENTAGE_VALUE
}

function refineCurrency(data: { calculationType: string; currency?: string }): boolean {
    return data.currency !== "GTQ" || data.calculationType !== "percentage"
}

function refinePalletValue(data: { calculationType: string; value: number }): boolean {
    return data.calculationType !== "per_pallet" || data.value > 0
}

// Mismo límite que el servidor: un costo por pallet solo puede ser Costo Distribución.
function refinePalletType(data: { calculationType: string; costType?: string }): boolean {
    return data.calculationType !== "per_pallet" || data.costType === undefined || data.costType === "distribution"
}
const palletTypeIssue = { message: "processingCost.form.palletDistributionOnly", path: ["costType"] }

const currencyIssue = { message: "processingCost.form.currencyPerWeightOnly", path: ["currency"] }

const createProcessingCostObject = z.object(processingCostShape)

export const createProcessingCostSchema = createProcessingCostObject.refine(refinePercentageBound, {
    message: "processingCost.form.percentageLimit",
    path: ["value"],
}).refine(refineCurrency, currencyIssue).refine(refinePalletValue, { message: "processingCost.form.palletValuePositive", path: ["value"] }).refine(refinePalletType, palletTypeIssue)

const updateProcessingCostObject = createProcessingCostObject.partial().extend({
    isActive: z.boolean().optional(),
    value: createProcessingCostObject.shape.value,
    calculationType: createProcessingCostObject.shape.calculationType,
})

export const updateProcessingCostSchema = updateProcessingCostObject.refine(refinePercentageBound, {
    message: "processingCost.form.percentageLimit",
    path: ["value"],
}).refine(refineCurrency, currencyIssue).refine(refinePalletValue, { message: "processingCost.form.palletValuePositive", path: ["value"] }).refine(refinePalletType, palletTypeIssue)

export const responseProcessingCostSchema = baseCatalogSchema.extend({
    displayName: z.string(),
    // DECIMAL en Postgres: Sequelize lo devuelve como string en un SELECT normal, pero como
    // número tras un .update() -- z.coerce.number() acepta ambos formatos.
    value: z.coerce.number(),
    calculationType: processingCostCalculationTypeEnum,
    currency: processingCostCurrencyEnum.catch("USD"),
    // Fuente en quetzales (Q/lb, 8 decimales) cuando currency es GTQ.
    valueGtq: z.coerce.number().nullable().optional(),
    code: z.string().nullable().catch(null),
    costType: processingCostTypeEnum.catch("manufacturing"),
    translations: z.array(z.object({
        language: z.string(),
        displayName: z.string(),
    })),
})

export type CreateProcessingCostInput = z.infer<typeof createProcessingCostSchema>
export type UpdateProcessingCostInput = z.infer<typeof updateProcessingCostSchema>
export type ProcessingCostResponse = z.infer<typeof responseProcessingCostSchema>

const processingCostSnapshotSchema = z.object({
    value: z.string(),
    valueGtq: z.string().nullable(),
    currency: processingCostCurrencyEnum,
    calculationType: processingCostCalculationTypeEnum,
    isActive: z.boolean(),
    displayName: z.string(),
    code: z.string().nullable(),
    costType: processingCostTypeEnum,
    translations: z.array(z.object({ language: z.string(), displayName: z.string() })),
})

export const processingCostRevisionSchema = z.object({
    id: z.number(),
    processingCostId: z.number(),
    revision: z.number().int().positive(),
    before: processingCostSnapshotSchema.nullable(),
    after: processingCostSnapshotSchema,
    createdById: z.number(),
    createdBy: z.object({ id: z.number(), name: z.string().nullable() }),
    createdAt: z.string(),
    reason: z.string().nullable(),
})
export type ProcessingCostRevision = z.infer<typeof processingCostRevisionSchema>
export type ProcessingCostSnapshot = z.infer<typeof processingCostSnapshotSchema>
