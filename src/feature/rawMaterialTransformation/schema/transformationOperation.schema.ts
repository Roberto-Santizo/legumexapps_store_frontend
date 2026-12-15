import { fitsScale } from "@/shared/schema/costPrecision"
import { z } from "zod"
import { decimalInputSchema } from "@/shared/schema/costPrecision"
import { MAX_GTQ_PER_USD, MAX_GTQ_PER_USD_DECIMALS, MIN_GTQ_PER_USD } from "@/feature/rawMaterialTransformation/constant/exchangeRate.constant"

// freezing = túnel de congelado (la energía viene de la plantilla del túnel).
export const OPERATION_STAGES = ["reception", "washing", "trimming", "processing", "freezing"] as const
export const DEFAULT_OPERATION_STAGES = ["reception", "washing", "trimming"] as const
export const MAX_OPERATION_LINES = 20
export const PRODUCT_STATES = ["raw_material", "washed", "trimmed", "frozen", "semi_processed"] as const
const positive = z.number().finite().positive().max(1_000_000_000)
const conversion = z.number().finite().gt(0).lte(100)
const code = z.string().trim().min(1).max(60)
const name = z.string().trim().min(1).max(120)
type ProductState = (typeof PRODUCT_STATES)[number]
// Misma regla que el servidor: si A se mide en materia prima, la conversión es el rendimiento de la
// transformación; si A ya está en el estado de salida, es 100 %. Solo los estados intermedios llevan % propio.
export const conversionFollowsYield = (inputState: ProductState) => inputState === "raw_material"
export const conversionIsDerived = (inputState: ProductState, targetState: ProductState) => conversionFollowsYield(inputState) || inputState === targetState
// Etapa de una configuración: solo qué plantilla (cuadrilla de una línea) la hace y, si se mide en un estado
// intermedio, su % propio. Las lb/h y el estado de medida vienen del catálogo "Rendimientos por línea".
const operationStageSchema = z.object({ stage: z.enum(OPERATION_STAGES), templateId: z.number().int().positive(), conversionPercentage: conversion.optional() })
export const operationConfigurationSchema = z.object({
    displayName: name, sourceCode: code, sourceName: name, targetCode: code, targetName: name,
    targetState: z.enum(PRODUCT_STATES), isActive: z.boolean(), expectedVersion: z.number().int().nonnegative(),
    stages: z.array(operationStageSchema).min(1).max(OPERATION_STAGES.length).refine(rows => new Set(rows.map(row => row.stage)).size === rows.length),
}).refine(value => value.sourceCode.toLowerCase() !== value.targetCode.toLowerCase(), { path: ["targetCode"] })
// Etapa tal como la devuelve el servidor: con el rendimiento vigente del catálogo (null si falta).
const resolvedOperationStageSchema = operationStageSchema.extend({
    capacityLbPerHour: z.number().nullable(), inputState: z.enum(PRODUCT_STATES).nullable(),
    capacityId: z.number().int().nullable(), capacityRevision: z.number().int().nullable(),
})
// Captura: rango 7–9 y hasta 6 decimales (constant/exchangeRate.constant.ts). La respuesta no se limita al rango
// para poder mostrar siempre la tasa guardada.
const rateFieldsSchema = z.object({ rateDate: z.iso.date(), source: z.string().trim().min(1).max(160) })
export const operationRateSchema = rateFieldsSchema.extend({
    gtqPerUsd: z.number().finite().min(MIN_GTQ_PER_USD, "transformationOperation.rateRange").max(MAX_GTQ_PER_USD, "transformationOperation.rateRange")
        .multipleOf(10 ** -MAX_GTQ_PER_USD_DECIMALS, "transformationOperation.rateDecimals").refine(value => fitsScale(value, MAX_GTQ_PER_USD_DECIMALS), { message: "transformationOperation.rateDecimals" }),
    expectedVersion: z.number().int().nonnegative(),
    confirmLargeChange: z.boolean().optional(),
})
const operationOverrideSchema = z.object({ stage: z.enum(OPERATION_STAGES), templateRevision: z.number().int().positive(), capacityLbPerHour: positive, conversionPercentage: conversion.optional(),
    configurationId: z.number().int().positive().optional(), configurationRevision: z.number().int().positive().optional(), templateId: z.number().int().positive().optional(),
}).refine(row => [row.configurationId, row.configurationRevision, row.templateId].every(value => value === undefined)
    || [row.configurationId, row.configurationRevision, row.templateId].every(value => value !== undefined))
export const transformationOperationSchema = z.object({
    mode: z.enum(["current", "saved"]), configurationId: z.number().int().positive(), configurationRevision: z.number().int().positive(),
    rateRevision: z.number().int().positive(), sourceCode: code, targetCode: code, savedTransformationId: z.number().int().positive().optional(),
    stages: z.array(operationOverrideSchema).min(1).max(MAX_OPERATION_LINES).refine(rows => {
        const keys = rows.map(row => row.configurationId == null ? row.stage : `${row.configurationId}:${row.stage}`)
        return new Set(keys).size === rows.length && (rows.every(row => row.configurationId == null) || rows.every(row => row.configurationId != null))
    }),
}).refine(value => (value.mode === "saved") === (value.savedTransformationId !== undefined))
export const operationConfigurationResultSchema = z.object(operationConfigurationSchema.shape).omit({ expectedVersion: true, stages: true })
    .extend({ id: z.number().int(), revision: z.number().int(), stages: z.array(resolvedOperationStageSchema) })
export const operationRateResultSchema = rateFieldsSchema.extend({ gtqPerUsd: positive, revision: z.number().int() })
const operationTemplateSchema = z.object({ id: z.number().int(), code: z.string(), displayName: z.string(), revision: z.number().int(), hourlyCostGtq: z.number(), totalHourlyCostGtq: z.number().optional(), lineName: z.string(), shift: z.string(),
    // Personal de la plantilla (puestos incluidos) y tipo de recurso; opcionales para respuestas anteriores.
    includedPositions: z.number().int().optional(), resourceType: z.enum(["labor", "equipment", "energy"]).optional() })
export const operationOptionsSchema = z.object({ configurations: z.array(operationConfigurationResultSchema), templates: z.array(operationTemplateSchema), rate: operationRateResultSchema.nullable() })
export const operationSnapshotSchema = z.object({
    formulaVersion: z.literal(1),
    configuration: z.object({ id: z.number().int(), revision: z.number().int(), displayName: z.string(), sourceCode: z.string(), targetCode: z.string(), targetState: z.enum(PRODUCT_STATES) }),
    rate: z.object({ revision: z.number().int(), gtqPerUsd: z.string(), rateDate: z.string(), source: z.string() }),
    stages: z.array(operationStageSchema.extend({ conversionPercentage: z.number(), inputState: z.enum(PRODUCT_STATES), capacityLbPerHour: z.number(),
        capacityId: z.number().int().optional(), capacityRevision: z.number().int().optional(), templateRevision: z.number().int(), templateCode: z.string(), templateName: z.string(), lineName: z.string(), shift: z.string(),
        hourlyCostGtq: z.string(), baseCapacityLbPerHour: z.number(), baseConversionPercentage: z.number(), equivalentLbPerHour: z.number(), costGtqPerPound: z.number(), costUsdPerProcessedPound: z.number(),
        selectionKey: z.string().optional(), configurationId: z.number().int().positive().optional(), configurationRevision: z.number().int().positive().optional(), configurationName: z.string().optional(),
        // Energía de la plantilla (túnel): kW × tarifa por hora; falta en plantillas sin energía y snapshots anteriores.
        energy: z.object({ powerKw: z.number(), energyRateGtqPerKwh: z.string(), hourlyCostGtq: z.string() }).optional(),
        energyCostGtqPerPound: z.number().optional(), energyCostUsdPerProcessedPound: z.number().optional(),
        // Depreciación del equipo de la plantilla (línea recta); falta en snapshots anteriores.
        depreciation: z.object({ category: z.string(), assetCostGtq: z.string(), residualValueGtq: z.string(), annualRatePercent: z.string(),
            hoursPerYear: z.string(), annualCostGtq: z.string(), hourlyCostGtq: z.string() }).optional(),
        depreciationCostGtqPerPound: z.number().optional(), depreciationCostUsdPerProcessedPound: z.number().optional() })),
})
// Salidas disponibles de un origen (GET /transformation-configurations/outputs): una por código de
// salida, con sus configuraciones activas, sus datos de catálogo si ya existe y su transformación.
export const transformationOutputSchema = z.object({
    targetCode: z.string(), targetName: z.string(), targetStates: z.array(z.enum(PRODUCT_STATES)),
    configurations: z.array(z.object({ id: z.number().int(), displayName: z.string(), targetState: z.enum(PRODUCT_STATES), stageCount: z.number().int() })),
    catalog: z.object({ rawMaterialId: z.number().int(), code: z.string(), displayName: z.string(), displayNameEn: z.string().nullable(),
        ingredientType: z.enum(["fruit", "vegetable", "pulp", "other"]), isActive: z.boolean() }).nullable(),
    transformationId: z.number().int().nullable(),
})
export type TransformationOutput = z.infer<typeof transformationOutputSchema>
export type OperationConfigurationValues = z.infer<typeof operationConfigurationSchema>
export type OperationConfiguration = z.infer<typeof operationConfigurationResultSchema>
export type OperationTemplate = z.infer<typeof operationTemplateSchema>
export type OperationOptions = z.infer<typeof operationOptionsSchema>
export type TransformationOperation = z.infer<typeof transformationOperationSchema>
export type OperationSnapshot = z.infer<typeof operationSnapshotSchema>
export type OperationRate = z.infer<typeof operationRateResultSchema>
export type ResolvedOperationStage = z.infer<typeof resolvedOperationStageSchema>
export type ProductStateValue = ProductState

// Rendimientos por línea (2026-12-14): lb/h de una línea (plantilla) con un SKU de salida, medidas en libras de ese
// SKU, como las entrega planta. El SKU es una materia prima procesada o un producto; puede cargarse antes de existir.
export const SKU_CODE_MAX = 60
export const lineCapacitySchema = z.object({
    id: z.number().int(),
    skuCode: z.string(), skuName: z.string().nullable(), skuKind: z.enum(["processed", "product"]).nullable(),
    template: z.object({ id: z.number().int(), code: z.string(), displayName: z.string(), isActive: z.boolean(), lineCode: z.string(), lineName: z.string(), shift: z.string() }),
    capacityLbPerHour: z.number(), isPrimary: z.boolean(),
    isActive: z.boolean(), revision: z.number().int(), updatedAt: z.string(), transformationCount: z.number().int(),
})
export const lineCapacitySavedSchema = lineCapacitySchema.extend({ recalculatedTransformations: z.number().int() })
export const lineCapacityFormSchema = z.object({
    templateId: z.number().int().positive(), skuCode: z.string().trim().min(1).max(SKU_CODE_MAX).transform(value => value.toUpperCase()),
    capacityLbPerHour: decimalInputSchema({ scale: 4, max: 1_000_000_000, positive: true }), isPrimary: z.boolean(), isActive: z.boolean(),
})
export type LineCapacity = z.infer<typeof lineCapacitySchema>
export type LineCapacityFormValues = z.input<typeof lineCapacityFormSchema>
export type LineCapacityInput = z.output<typeof lineCapacityFormSchema>
export type LineCapacityUpdate = Pick<LineCapacityInput, "capacityLbPerHour" | "isPrimary" | "isActive"> & { expectedVersion: number }

