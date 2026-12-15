import z from "zod"

const count = z.number().int().nonnegative()
const rowBase = { row: z.number().int(), lineCode: z.string(), templateCode: z.string(), skuCode: z.string(), productName: z.string() }

// Vista previa de la carga del archivo de rendimientos de planta (POST /line-capacities/bulk/preview).
export const lineCapacityImportPreviewSchema = z.object({
    previewHash: z.string().regex(/^[a-f0-9]{64}$/).nullable(),
    summary: z.object({ rows: count, created: count, updated: count, unchanged: count, skippedZero: count, skippedUnknownLine: count, recalculated: count, warnings: count }),
    created: z.array(z.object({ ...rowBase, capacityLbPerHour: z.number(), isPrimary: z.boolean() })),
    updated: z.array(z.object({ ...rowBase, before: z.number(), after: z.number(), percent: z.number().nullable(), warning: z.boolean(),
        primaryBefore: z.boolean(), primaryAfter: z.boolean(), reactivated: z.boolean(), recalculated: count })),
    // Códigos de línea del archivo que no existen en el sistema: sus filas se omiten.
    unknownLines: z.array(z.object({ lineCode: z.string(), lineName: z.string(), rows: count })),
    issues: z.array(z.object({ row: z.number().int(), field: z.string(), message: z.string() })),
})
export const lineCapacityImportResultSchema = lineCapacityImportPreviewSchema.shape.summary

export type LineCapacityImportPreview = z.infer<typeof lineCapacityImportPreviewSchema>
