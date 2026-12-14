import z from "zod"

export const SOURCE_BULK_FIELDS = ["displayName", "ingredientType", "costPerPound", "yieldPercentage"] as const

const count = z.number().int().nonnegative()

export const sourceBulkPreviewSchema = z.object({
    previewHash: z.string().regex(/^[a-f0-9]{64}$/).nullable(),
    summary: z.object({ rows: count, created: count, updated: count, unchanged: count, recalculated: count, warnings: count }),
    created: z.array(z.object({
        row: z.number().int(),
        code: z.string(),
        displayName: z.string(),
        ingredientType: z.string(),
        costPerPound: z.number(),
        yieldPercentage: z.number(),
    })),
    updated: z.array(z.object({
        row: z.number().int(),
        code: z.string(),
        displayName: z.string(),
        fields: z.array(z.object({
            field: z.enum(SOURCE_BULK_FIELDS),
            before: z.string().nullable(),
            after: z.string().nullable(),
            percent: z.number().nullable(),
            warning: z.enum(["large_change", "zero_cost"]).nullable(),
        })),
        transformations: z.array(z.object({ code: z.string(), before: z.number().nullable(), after: z.number() })),
    })),
    issues: z.array(z.object({ row: z.number().int(), field: z.string(), message: z.string() })),
})

export const sourceBulkResultSchema = z.object({ created: count, updated: count, unchanged: count, recalculated: count })

export type SourceBulkPreview = z.infer<typeof sourceBulkPreviewSchema>
