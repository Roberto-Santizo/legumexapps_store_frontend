import { z } from "zod"
import { costAmountSchema, decimalInputSchema } from "@/shared/schema/costPrecision"

// Catálogo de materias primas de origen (tal como se compran). Su costo USD/lb es el único costo de
// compra de todas sus transformaciones y solo se edita aquí, igual que su recuperación (rendimiento);
// el código es fijo después de crearlo. Recuperación nula = origen anterior a ese campo, sin capturar.
export const SOURCE_INGREDIENT_TYPES = ["fruit", "vegetable", "pulp", "other"] as const

export const unprocessedRawMaterialSchema = z.object({
    id: z.number().int(),
    code: z.string(),
    displayName: z.string(),
    costPerPound: z.number(),
    yieldPercentage: z.number().nullable(),
    // Tipo de materia prima (2026-12-03): se define aquí y lo heredan sus materias primas procesadas. Nulo = origen antiguo.
    ingredientType: z.enum(SOURCE_INGREDIENT_TYPES).nullable().optional().catch(null),
    transformationCount: z.number().int(),
    updatedAt: z.string(),
})
export type UnprocessedRawMaterial = z.infer<typeof unprocessedRawMaterialSchema>

export const unprocessedRawMaterialUpdateResultSchema = unprocessedRawMaterialSchema.extend({
    recalculatedTransformations: z.number().int(),
})

// Espejo de createUnprocessedRawMaterialSchema / updateUnprocessedRawMaterialSchema del backend.
export const unprocessedRawMaterialFormSchema = z.object({
    code: z.string().trim().min(1).max(60),
    displayName: z.string().trim().min(1).max(120),
    costPerPound: costAmountSchema,
    yieldPercentage: decimalInputSchema({ scale: 4, max: 100, positive: true }),
    ingredientType: z.enum(SOURCE_INGREDIENT_TYPES),
})
export type UnprocessedRawMaterialFormValues = z.infer<typeof unprocessedRawMaterialFormSchema>
