import z from "zod"

const status = z.enum(["created", "existing"])
const count = z.number().int().nonnegative()

export const productionImportSummarySchema = z.object({
    sourcesCreated: count, sourcesExisting: count, capacitiesCreated: count, capacitiesExisting: count, routes: count, linked: count, errors: count,
})

export const productionImportPreviewSchema = z.object({
    previewHash: z.string().regex(/^[a-f0-9]{64}$/),
    summary: productionImportSummarySchema,
    issues: z.array(z.object({ sheet: z.string(), row: z.number().int(), field: z.string(), message: z.string() })),
    sources: z.array(z.object({ row: z.number().int(), code: z.string(), displayName: z.string(), status })),
    // Rendimientos: línea (plantilla) + SKU de salida + lb/h.
    capacities: z.array(z.object({ row: z.number().int(), templateCode: z.string(), skuCode: z.string(), capacityLbPerHour: z.number(), status })),
    routes: z.array(z.object({ row: z.number().int(), outputCode: z.string(), outputName: z.string(), sourceCode: z.string(), stages: count, costs: count, linked: z.boolean(), costPerPound: z.number() })),
})

export type ProductionImportPreview = z.infer<typeof productionImportPreviewSchema>
