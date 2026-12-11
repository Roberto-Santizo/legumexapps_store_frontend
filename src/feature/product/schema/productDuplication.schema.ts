import { z } from "zod"
import { createProductSchema } from "./product.schema"
import { createProductVariantSchema } from "./productVariant.schema"

const skuCode = createProductVariantSchema.shape.skuCode
export const duplicateProductSchema = z.object({
    displayName: createProductSchema.shape.displayName,
    clientId: createProductSchema.shape.clientId,
    subCategoryId: createProductSchema.shape.subCategoryId,
    // Un producto = un SKU (2026-12-10): la copia lleva a lo sumo el SKU del original, con código nuevo.
    variants: z.array(z.object({ fromVariantId: z.number().int().positive(), skuCode }).strict()).max(1),
}).strict()
export const duplicateProductFormSchema = duplicateProductSchema.omit({ variants: true }).extend({
    variants: z.array(z.object({ fromVariantId: z.number().int().positive(), selected: z.boolean(), skuCode: z.string() })),
}).superRefine((value, ctx) => {
    const used = new Set<string>()
    if (value.variants.filter(row => row.selected).length > 1) ctx.addIssue({ code: "custom", message: "duplication.singleSku", path: ["variants"] })
    value.variants.forEach((row, index) => {
        if (!row.selected) return
        const result = skuCode.safeParse(row.skuCode)
        if (!result.success) for (const issue of result.error.issues) ctx.addIssue({ ...issue, path: ["variants", index, "skuCode", ...issue.path] })
        const key = row.skuCode.trim().toLowerCase()
        if (used.has(key)) ctx.addIssue({ code: "custom", message: "duplication.repeatedSku", path: ["variants", index, "skuCode"] })
        used.add(key)
    })
})
export type DuplicateProductInput = z.infer<typeof duplicateProductSchema>
export type DuplicateProductFormValues = z.infer<typeof duplicateProductFormSchema>
