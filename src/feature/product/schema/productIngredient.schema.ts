import { fitsScale } from "@/shared/schema/costPrecision"
import { z } from "zod"
import { baseCatalogSchema } from "@/shared/schema/baseCatalog.schema"

// Ingrediente agregado (sal, azúcar...) -- "grams" medidos en una presentación de
// "referenceNetWeightGrams" (ej. 40 g en 2000 g). El backend deriva el % al cotizar y lo escala a
// cada presentación; acá no se convierte nada. Mismo contrato que el backend
// (productIngredient.schema.ts): ambos requeridos también al editar.
export const createProductIngredientSchema = z.object({
    productId: z.number().int().positive(),
    ingredientId: z.number().int().positive(),
    grams: z.number().positive().max(9999999.999).multipleOf(0.001).refine(value => fitsScale(value, 3), { message: "errors.zod.tooManyDigits" }),
    // 6 decimales, como el peso de la presentación (2026-12-28): 16 oz = 453.59237 g.
    referenceNetWeightGrams: z.number().positive().max(99999999.999999).multipleOf(0.000001).refine(value => fitsScale(value, 6), { message: "errors.zod.tooManyDigits" }),
})

const updateProductIngredientSchema = createProductIngredientSchema.partial().extend({
    grams: createProductIngredientSchema.shape.grams,
    referenceNetWeightGrams: createProductIngredientSchema.shape.referenceNetWeightGrams,
})

export const responseProductIngredientSchema = baseCatalogSchema.extend({
    productId: z.number().int(),
    ingredientId: z.number().int(),
    // DECIMAL en Postgres: string en un SELECT normal, número tras un .create()/.update() -- mismo
    // caso que productRawMaterial.schema.ts, z.coerce.number() acepta ambos.
    grams: z.coerce.number(),
    referenceNetWeightGrams: z.coerce.number(),
})

export type CreateProductIngredientInput = z.infer<typeof createProductIngredientSchema>
export type UpdateProductIngredientInput = z.infer<typeof updateProductIngredientSchema>
export type ProductIngredientResponse = z.infer<typeof responseProductIngredientSchema>
