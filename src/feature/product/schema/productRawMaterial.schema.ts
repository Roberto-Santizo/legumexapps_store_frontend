import { z } from "zod"
import { baseCatalogSchema } from "@/shared/schema/baseCatalog.schema"
import { decimalInputSchema } from "@/shared/schema/costPrecision"

export const createProductRawMaterialSchema = z.object({
    productId: z.number().int().positive(),
    rawMaterialId: z.number().int().positive(),
    // Receta por caja en libras, como la fórmula del sistema de Legumex (2026-12-10). DECIMAL(14,6).
    poundsPerBox: decimalInputSchema({ scale: 6, max: 99_999, positive: true }),
})

const updateProductRawMaterialSchema = createProductRawMaterialSchema.partial()

export const responseProductRawMaterialSchema = baseCatalogSchema.extend({
    productId: z.number().int(),
    rawMaterialId: z.number().int(),
    // DECIMAL en Postgres: Sequelize lo devuelve como string en un SELECT normal, pero como
    // número tras un .update() -- z.coerce.number() acepta ambos formatos.
    percentage: z.coerce.number().nullable(),
    // Libras por caja (receta nueva); null en filas anteriores que solo tienen %.
    poundsPerBox: z.coerce.number().nullable().optional(),
})

export type CreateProductRawMaterialInput = z.infer<typeof createProductRawMaterialSchema>
export type UpdateProductRawMaterialInput = z.infer<typeof updateProductRawMaterialSchema>
export type ProductRawMaterialResponse = z.infer<typeof responseProductRawMaterialSchema>
