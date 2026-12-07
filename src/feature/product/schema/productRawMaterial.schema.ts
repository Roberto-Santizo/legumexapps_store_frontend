import { z } from "zod"
import { baseCatalogSchema } from "@/shared/schema/baseCatalog.schema"
import { decimalInputSchema } from "@/shared/schema/costPrecision"

export const createProductRawMaterialSchema = z.object({
    productId: z.number().int().positive(),
    rawMaterialId: z.number().int().positive(),
    // Lo fija el admin y el cliente no puede alterarlo.
    // DECIMAL(5,2): más de 2 decimales se rechaza (antes 0.12345 % se guardaba 0.12 %).
    percentage: decimalInputSchema({ scale: 2, max: 100, positive: true }),
})

const updateProductRawMaterialSchema = createProductRawMaterialSchema.partial()

export const responseProductRawMaterialSchema = baseCatalogSchema.extend({
    productId: z.number().int(),
    rawMaterialId: z.number().int(),
    // DECIMAL en Postgres: Sequelize lo devuelve como string en un SELECT normal, pero como
    // número tras un .update() -- z.coerce.number() acepta ambos formatos.
    percentage: z.coerce.number().nullable(),
})

export type CreateProductRawMaterialInput = z.infer<typeof createProductRawMaterialSchema>
export type UpdateProductRawMaterialInput = z.infer<typeof updateProductRawMaterialSchema>
export type ProductRawMaterialResponse = z.infer<typeof responseProductRawMaterialSchema>
