import { z } from "zod"
import { createProductSchema } from "./product.schema"
import { createProductVariantSchema } from "./productVariant.schema"

const skuCode = createProductVariantSchema.shape.skuCode
export const duplicateProductSchema = z.object({
    displayName: createProductSchema.shape.displayName,
    clientId: createProductSchema.shape.clientId,
    subCategoryId: createProductSchema.shape.subCategoryId,
    variants: z.array(z.object({ fromVariantId: z.number().int().positive(), skuCode }).strict()),
}).strict()
export const duplicateProductFormSchema = duplicateProductSchema.omit({ variants: true }).extend({
    variants: z.array(z.object({ fromVariantId: z.number().int().positive(), selected: z.boolean(), skuCode: z.string() })),
}).superRefine((value, ctx) => {
    const used = new Set<string>()
    value.variants.forEach((row, index) => {
        if (!row.selected) return
        const result = skuCode.safeParse(row.skuCode)
        if (!result.success) for (const issue of result.error.issues) ctx.addIssue({ ...issue, path: ["variants", index, "skuCode", ...issue.path] })
        const key = row.skuCode.trim().toLowerCase()
        if (used.has(key)) ctx.addIssue({ code: "custom", message: "duplication.repeatedSku", path: ["variants", index, "skuCode"] })
        used.add(key)
    })
})
export const duplicateProductVariantSchema = z.object({ skuCode, presentationId: createProductVariantSchema.shape.presentationId }).strict()
export type DuplicateProductInput = z.infer<typeof duplicateProductSchema>
export type DuplicateProductFormValues = z.infer<typeof duplicateProductFormSchema>
export type DuplicateProductVariantInput = z.infer<typeof duplicateProductVariantSchema>
