import { z } from "zod"
import { DELIVERY_TERMS } from "../constant/deliveryTerm.constant"
import { baseCatalogSchema } from "@/shared/schema/baseCatalog.schema"
import { FULFILLMENT_ROUTES } from "@/feature/product/constant/fulfillmentRoute.constant"

export const createProductVariantSchema = z.object({
    skuCode: z.string().trim().min(1).max(60),
    productId: z.number().int().positive(),
    // Requerido: cada SKU es un producto en UNA presentación, inmutable una vez creada (el select queda
    // deshabilitado en edición). Una variante por producto/presentación, además del SKU global único.
    presentationId: z.number().int().positive(),
    // Requeridos: alimentan el cálculo (bagsPerPallet = boxesPerPallet * bagsPerBox), no pueden
    // quedar opcionales con un fallback silencioso.
    boxesPerPallet: z.number().int().positive(),
    bagsPerBox: z.number().int().positive(),
    unitsPerIntermediatePackage: z.number().int().positive().optional(),
    // On: every pallet carries the standard pallet kit and the SKU may not repeat tarima, esquineros or stretch.
    usesPalletKit: z.boolean().optional(),
    // Default del SKU; el cotizador del admin puede cambiarla en cada cotización.
    defaultFulfillmentRoute: z.enum(FULFILLMENT_ROUTES).optional(),
    defaultDeliveryTerm: z.enum(DELIVERY_TERMS).optional(),
})

// boxesPerPallet/bagsPerBox siguen siendo requeridos dentro del partial.
const updateProductVariantSchema = createProductVariantSchema.partial().extend({
    skuCode: createProductVariantSchema.shape.skuCode,
    boxesPerPallet: createProductVariantSchema.shape.boxesPerPallet,
    bagsPerBox: createProductVariantSchema.shape.bagsPerBox,
    presentationId: createProductVariantSchema.shape.presentationId,
})

export const responseProductVariantSchema = baseCatalogSchema.extend({
    skuCode: z.string(),
    productId: z.number().int(),
    presentationId: z.number().int().nullable(),
    boxesPerPallet: z.number().int().nullable(),
    bagsPerBox: z.number().int().nullable(),
    unitsPerIntermediatePackage: z.number().int().nullable(),
    usesPalletKit: z.boolean(),
    defaultFulfillmentRoute: z.enum(FULFILLMENT_ROUTES).catch("direct"),
    defaultDeliveryTerm: z.enum(DELIVERY_TERMS).catch("exw"),
})

export type CreateProductVariantInput = z.infer<typeof createProductVariantSchema>
export type UpdateProductVariantInput = z.infer<typeof updateProductVariantSchema>
export type ProductVariantResponse = z.infer<typeof responseProductVariantSchema>
