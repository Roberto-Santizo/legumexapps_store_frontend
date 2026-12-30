import { z } from "zod"
import { decimalInputSchema } from "@/shared/schema/costPrecision"
import { MAX_ROUTE_STAGES, OPERATION_STAGES, PRODUCT_STATES, operationConfigurationResultSchema, operationSnapshotSchema, stageLineKey } from "@/feature/rawMaterialTransformation/schema/transformationOperation.schema"
import type { OperationConfigurationValues } from "@/feature/rawMaterialTransformation/schema/transformationOperation.schema"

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
    stagesRequired: "transformationOperation.route.stagesRequired",
    duplicateLine: "transformationOperation.route.duplicateLine",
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

// Etapa de la ruta: qué línea (plantilla) la hace. Las lb/h salen de Rendimientos por línea (línea + SKU de salida).
const routeStageSchema = z.object({ stage: z.enum(OPERATION_STAGES), templateId: z.number().int().positive() })
// Ruta guardada del producto (una por producto, 2026-12-29): su id y revisión deciden si el guardado la crea o la
// actualiza; sus nombres se conservan para no crear una versión nueva solo por el nombre.
const existingRouteSchema = z.object({ id: z.number().int().positive(), revision: z.number().int().positive(), displayName: z.string(), targetName: z.string(), sourceCode: z.string() })

// Transformación de MP = ruta + costo en un solo paso (2026-12-29): el formulario captura las etapas de la ruta del
// producto y los datos de la MP procesada, y se guardan juntos (POST/PUT /transformation-configurations/.../with-output).
// El costo del origen y su recuperación se muestran del catálogo de orígenes: el servidor los toma de allí, no se envían.
// Sin cantidad a transformar (decisión del dueño, 2026-12-28): el costo por libra no depende de ella.
const transformationBaseSchema = z.object({
    route: existingRouteSchema.optional(),
    targetState: z.enum(PRODUCT_STATES),
    stages: z.array(routeStageSchema).min(1, CUSTOM_RULE_MESSAGES.stagesRequired).max(MAX_ROUTE_STAGES),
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

type RouteRules = { unprocessedCode: string; processedCode: string; stages: { stage: string; templateId: number }[] }
function withRouteRules<T extends z.ZodType<RouteRules>>(schema: T) {
    return schema.refine(values => values.unprocessedCode.trim().toLowerCase() !== values.processedCode.trim().toLowerCase(), {
        path: ["processedCode"], message: CUSTOM_RULE_MESSAGES.codesMustDiffer,
    }).refine(values => new Set(values.stages.map(stageLineKey)).size === values.stages.length, {
        path: ["stages"], message: CUSTOM_RULE_MESSAGES.duplicateLine,
    })
}

export const transformationFormSchema = withRouteRules(transformationBaseSchema)

export type TransformationFormValues = z.infer<typeof transformationFormSchema>
export type RouteStageValues = TransformationFormValues["stages"][number]

type TransformationCostLineValues = TransformationFormValues["costs"][number]

// Lo que necesita la vista previa: lo mismo que el guardado, sin el costo ni la recuperación del origen.
const routeOutputDraftSchema = withRouteRules(transformationBaseSchema.omit({ inputCostPerPound: true, yieldPercentage: true }))
type RouteOutputDraft = z.infer<typeof routeOutputDraftSchema>

function normalizeCost(cost: TransformationCostLineValues): TransformationCostLineValues {
    return { ...cost, poundsPerUnit: basisNeedsPounds(cost.costBasis) ? cost.poundsPerUnit ?? null : null }
}

export type RouteOutputPayload = {
    route: OperationConfigurationValues
    output: { processedName: string; processedNameEn?: string; ingredientType: TransformationFormValues["ingredientType"]; linkExistingRawMaterial?: boolean
        freightPerPound: number; costs: TransformationCostLineValues[]; expectedTransformationRevision?: number }
}
export type RouteOutputRequest = { routeId?: number; payload: RouteOutputPayload }

function routeOutputRequest(values: RouteOutputDraft): RouteOutputRequest {
    const name = values.processedName.trim()
    return {
        routeId: values.route?.id,
        payload: {
            // Una ruta por producto: se llama como el producto (las rutas que ya existen conservan su nombre).
            route: { displayName: values.route?.displayName || name, sourceCode: values.unprocessedCode.trim(), sourceName: values.unprocessedName.trim(),
                targetCode: values.processedCode.trim(), targetName: values.route?.targetName || name, targetState: values.targetState, isActive: true,
                expectedVersion: values.route?.revision ?? 0, stages: values.stages.map(({ stage, templateId }) => ({ stage, templateId })) },
            output: { processedName: name, processedNameEn: values.processedNameEn?.trim() || undefined, ingredientType: values.ingredientType,
                linkExistingRawMaterial: values.linkExistingRawMaterial, freightPerPound: values.freightPerPound,
                // La mano de obra la calcula la ruta: un concepto manual de mano de obra (registros anteriores) ya no se envía.
                costs: values.costs.filter(cost => cost.category !== "direct_labor").map(normalizeCost),
                expectedTransformationRevision: values.expectedRevision },
        },
    }
}

export function toRouteOutputSaveRequest(values: TransformationFormValues): RouteOutputRequest {
    return routeOutputRequest(values)
}

// Vista previa: solo si los datos ya son válidos (si no, no se consulta al servidor).
export function toRouteOutputPreviewRequest(values: unknown): RouteOutputRequest | null {
    const parsed = routeOutputDraftSchema.safeParse(values)
    return parsed.success ? routeOutputRequest(parsed.data) : null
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

// Vista previa de ruta + costo: el mismo camino del guardado, revertido. Trae el costo de catálogo actual (antes → después),
// cuántas rutas activas anteriores del producto se desactivarían y la transformación que ya existe para esa salida.
export const routeOutputPreviewSchema = z.object({
    calculation: transformationPreviewResultSchema,
    previousCatalogCostPerPound: z.number().nullable(),
    replacedRoutes: z.number().int().nonnegative(),
    existingTransformation: z.object({ id: z.number().int(), revision: z.number().int() }).nullable(),
})
export const routeOutputSavedSchema = z.object({
    route: operationConfigurationResultSchema,
    transformation: transformationDetailSchema,
    previousCatalogCostPerPound: z.number().nullable(),
    replacedRoutes: z.number().int().nonnegative(),
    unchanged: z.boolean(),
})
