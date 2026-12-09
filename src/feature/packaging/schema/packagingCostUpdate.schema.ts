import z from "zod"

export const PACKAGING_COST_FIELDS = [
    "unitCost", "lowVolumeMaximumQuantity",
    "mediumVolumeUnitCost", "mediumVolumeMaximumQuantity",
    "highVolumeUnitCost", "highVolumeMaximumQuantity",
    "fourthVolumeUnitCost", "fourthVolumeMaximumQuantity",
] as const

const count = z.number().int().nonnegative()

export const packagingCostUpdatePreviewSchema = z.object({
    previewHash: z.string().regex(/^[a-f0-9]{64}$/).nullable(),
    summary: z.object({ rows: count, changed: count, unchanged: count, warnings: count }),
    changes: z.array(z.object({
        row: z.number().int(),
        id: z.number().int(),
        code: z.string(),
        displayName: z.string(),
        classification: z.string(),
        fields: z.array(z.object({
            field: z.enum(PACKAGING_COST_FIELDS),
            before: z.string().nullable(),
            after: z.string().nullable(),
            percent: z.number().nullable(),
            warning: z.enum(["large_change", "zero_cost", "removed"]).nullable(),
        })),
    })),
    issues: z.array(z.object({ row: z.number().int(), field: z.string(), message: z.string() })),
})

export const packagingCostUpdateResultSchema = z.object({ updated: count, unchanged: count })

export type PackagingCostUpdatePreview = z.infer<typeof packagingCostUpdatePreviewSchema>
