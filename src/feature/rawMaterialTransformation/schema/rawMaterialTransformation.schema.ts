import { z } from "zod"
import { decimalInputSchema } from "@/shared/schema/costPrecision"
import { OPERATION_STAGES, operationSnapshotSchema, transformationOperationSchema } from "@/feature/rawMaterialTransformation/schema/transformationOperation.schema"

export const TRANSFORMATION_COST_CATEGORIES = ["direct_labor", "packaging", "other"] as const
export const ADDITIONAL_COST_CATEGORIES = ["packaging", "other"] as const
export const TRANSFORMATION_COST_BASES = ["per_processed_pound", "per_input_pound", "per_unit", "per_batch"] as const
export const MAX_TRANSFORMATION_COST_LINES = 100

export type TransformationCostCategory = (typeof TRANSFORMATION_COST_CATEGORIES)[number]
export type TransformationCostBasis = (typeof TRANSFORMATION_COST_BASES)[number]

const ingredientTypeEnum = z.enum(["fruit", "vegetable", "pulp", "other"])

export function basisNeedsPounds(basis: TransformationCostBasis): boolean {
    return basis === "per_unit" || basis === "per_batch"
}

// Mensajes de reglas propias: claves i18n que el formulario traduce (ver transformationFieldError).
export const CUSTOM_RULE_MESSAGES = {
    codesMustDiffer: "rawMaterialTransformation.validation.codesMustDiffer",
    poundsRequired: "rawMaterialTransformation.validation.poundsRequired",
    quantityRequired: "rawMaterialTransformation.validation.quantityRequired",
    operationRequired: "transformationOperation.laborParametersRequired",
} as const

const costLineFormSchema = z.object({
    category: z.enum(TRANSFORMATION_COST_CATEGORIES),
    conceptName: z.string().trim().min(1).max(120),
    // Mismas escalas que el servidor: importes DECIMAL(24,12), libras por unidad DECIMAL(14,4).
    amount: decimalInputSchema({ scale: 12, max: 1_000_000_000 }),
    costBasis: z.enum(TRANSFORMATION_COST_BASES),
    poundsPerUnit: decimalInputSchema({ scale: 4, max: 9_999_999_999, positive: true }).nullable().optional(),
}).superRefine((line, ctx) => {
    if (basisNeedsPounds(line.costBasis) && line.poundsPerUnit == null) {
        ctx.addIssue({ code: "custom", path: ["poundsPerUnit"], message: CUSTOM_RULE_MESSAGES.poundsRequired })
    }
})

// Espejo del contrato del backend (saveRawMaterialTransformationSchema). Todos los importes en USD.
// El costo final NUNCA se envía: el servidor lo calcula.
const transformationBaseSchema = z.object({
    inputQuantityPounds: z.number().finite().positive().max(9_999_999_999).optional(),
    operation: transformationOperationSchema.nullable().optional(),
    unprocessedCode: z.string().trim().min(1).max(60),
    unprocessedName: z.string().trim().min(1).max(120),
    processedCode: z.string().trim().min(1).max(60),
    processedName: z.string().trim().min(1).max(120),
    processedNameEn: z.string().trim().max(120).optional(),
    ingredientType: ingredientTypeEnum,
    // Solo al crear: vincular una salida que ya existe en el catálogo sin transformación.
    linkExistingRawMaterial: z.boolean().optional(),
    // Solo al editar: si la transformación cambió desde que se abrió el formulario, el servidor responde 409.
    expectedRevision: z.number().int().nonnegative().optional(),
    inputCostPerPound: decimalInputSchema({ scale: 12, max: 1_000_000_000 }),
    freightPerPound: decimalInputSchema({ scale: 12, max: 1_000_000_000 }),
    yieldPercentage: decimalInputSchema({ scale: 4, max: 100, positive: true }),
    costs: z.array(costLineFormSchema).max(MAX_TRANSFORMATION_COST_LINES),
})

export const transformationFormSchema = transformationBaseSchema.refine(values => values.inputQuantityPounds != null, {
    path: ["inputQuantityPounds"], message: CUSTOM_RULE_MESSAGES.quantityRequired,
}).refine((values) => values.unprocessedCode.trim().toLowerCase() !== values.processedCode.trim().toLowerCase(), {
    path: ["processedCode"],
    message: CUSTOM_RULE_MESSAGES.codesMustDiffer,
}).refine(values => !!values.operation, {
    path: ["operation"], message: CUSTOM_RULE_MESSAGES.operationRequired,
})

export type TransformationFormValues = z.infer<typeof transformationFormSchema>

type TransformationCostLineValues = TransformationFormValues["costs"][number]

const previewSchema = transformationBaseSchema.pick({
    inputQuantityPounds: true,
    operation: true,
    inputCostPerPound: true,
    freightPerPound: true,
    yieldPercentage: true,
    costs: true,
})
export type TransformationPreviewInput = z.infer<typeof previewSchema>

function normalizeCost(cost: TransformationCostLineValues): TransformationCostLineValues {
    return { ...cost, poundsPerUnit: basisNeedsPounds(cost.costBasis) ? cost.poundsPerUnit ?? null : null }
}

export function toTransformationPayload(values: TransformationFormValues): TransformationFormValues {
    return {
        ...values,
        processedNameEn: values.processedNameEn?.trim() ? values.processedNameEn.trim() : undefined,
        costs: values.costs.map(normalizeCost),
    }
}

// Vista previa: solo si los datos de cálculo ya son válidos (si no, no se consulta al servidor).
export function toPreviewPayload(values: unknown): TransformationPreviewInput | null {
    const parsed = previewSchema.safeParse(values)
    if (!parsed.success || !parsed.data.operation) return null
    if (parsed.data.operation) {
        const identity = transformationBaseSchema.pick({ unprocessedCode: true, processedCode: true }).safeParse(values)
        if (!identity.success || identity.data.unprocessedCode.toLowerCase() !== parsed.data.operation.sourceCode.toLowerCase()
            || identity.data.processedCode.toLowerCase() !== parsed.data.operation.targetCode.toLowerCase()) return null
    }
    return { ...parsed.data, costs: parsed.data.costs.map(normalizeCost) }
}

const listItemSchema = z.object({
    id: z.number().int(),
    unprocessedRawMaterialId: z.number().int(),
    unprocessedCode: z.string(),
    unprocessedName: z.string(),
    inputCostPerPound: z.number(),
    // Fecha de la última actualización del origen (su costo se edita en su propio catálogo).
    sourceUpdatedAt: z.string().optional(),
    processedRawMaterialId: z.number().int(),
    processedCode: z.string(),
    processedName: z.string(),
    processedIsActive: z.boolean(),
    catalogCostPerPound: z.number().nullable(),
    yieldPercentage: z.number(),
    inputCostUsdPerPound: z.number(),
    processedCostUsd: z.number(),
    // Revisión del costo (sube en cada guardado o recálculo automático); se envía al editar.
    revision: z.number().int().nonnegative().optional(),
    createdAt: z.string(),
    updatedAt: z.string(),
})

export const transformationListItemSchema = listItemSchema
export type TransformationListItem = z.infer<typeof listItemSchema>

const transformationQuantitySnapshotSchema = z.object({
    formulaVersion: z.literal(1),
    inputQuantityPounds: z.number().finite().positive(),
    expectedOutputPounds: z.number().finite().nonnegative(),
    expectedLossPounds: z.number().finite().nonnegative(),
    totalCostUsd: z.number().finite().nonnegative(),
    stages: z.array(z.object({
        stage: z.enum(OPERATION_STAGES),
        estimatedHours: z.number().finite().nonnegative(),
        selectionKey: z.string().optional(), templateName: z.string().optional(), lineName: z.string().optional(),
    })),
})
export type TransformationQuantitySnapshot = z.infer<typeof transformationQuantitySnapshotSchema>

// Historial de costos (GET /raw-material-transformations/:id/revisions): cada guardado o recálculo.
export const TRANSFORMATION_REVISION_TRIGGERS = ["create", "update", "manual_recalculation", "source_cost", "labor_template", "exchange_rate", "configuration", "line_capacity"] as const
export const transformationRevisionSchema = z.object({
    revision: z.number().int().positive(),
    trigger: z.enum(TRANSFORMATION_REVISION_TRIGGERS).catch("update"),
    reason: z.string(),
    createdByName: z.string().nullable(),
    savedAt: z.string(),
    previousCatalogCostPerPound: z.number().nullable(),
    catalogCostPerPound: z.number(),
    processedCostUsd: z.number(),
})
export type TransformationRevision = z.infer<typeof transformationRevisionSchema>

export const transformationDetailSchema = listItemSchema.extend({
    quantitySnapshot: transformationQuantitySnapshotSchema.nullable().optional(),
    operationSnapshot: operationSnapshotSchema.nullable().optional(),
    processedNameEn: z.string().nullable(),
    ingredientType: ingredientTypeEnum,
    freightPerPound: z.number(),
    freightUsdPerPound: z.number(),
    rawMaterialCostUsd: z.number(),
    directLaborCostUsd: z.number(),
    packagingCostUsd: z.number(),
    otherCostUsd: z.number(),
    siblingCount: z.number().int(),
    costs: z.array(z.object({
        id: z.number().int(),
        category: z.enum(TRANSFORMATION_COST_CATEGORIES),
        conceptName: z.string(),
        amount: z.number(),
        costBasis: z.enum(TRANSFORMATION_COST_BASES),
        poundsPerUnit: z.number().nullable(),
        costUsdPerProcessedPound: z.number(),
    })),
})
export type TransformationDetail = z.infer<typeof transformationDetailSchema>

export const transformationPreviewResultSchema = z.object({
    quantitySnapshot: transformationQuantitySnapshotSchema.nullable().optional(),
    operationSnapshot: operationSnapshotSchema.optional(),
    inputCostUsdPerPound: z.number(),
    freightUsdPerPound: z.number(),
    rawMaterialCostUsd: z.number(),
    directLaborCostUsd: z.number(),
    packagingCostUsd: z.number(),
    otherCostUsd: z.number(),
    processedCostUsd: z.number(),
    catalogCostPerPound: z.number(),
    lines: z.array(z.object({ costUsdPerProcessedPound: z.number() })),
})
export type TransformationPreviewResult = z.infer<typeof transformationPreviewResultSchema>
