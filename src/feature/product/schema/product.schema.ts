import { z } from "zod"
import { baseCatalogSchema } from "@/shared/schema/baseCatalog.schema"
import { costAmountSchema } from "@/shared/schema/costPrecision"
import { FULFILLMENT_ROUTES } from "@/feature/product/constant/fulfillmentRoute.constant"

const imageInputSchema = z.string().nullable().optional()

// Traducción a inglés opcional; Product solo tiene displayName.
const productTranslationInputSchema = z.object({
    displayName: z.string().trim().max(120).optional(),
})

export const createProductSchema = z.object({
    subCategoryId: z.number().int().positive(),
    // Requerido: cada Producto pertenece a exactamente un Cliente real (ver
    // feature/client/ -- no confundir con salesperson/, la cuenta que cotiza).
    clientId: z.number().int().positive(),
    displayName: z.string().trim().min(1).max(120),
    isOrganic: z.boolean().optional(),
    // Ajuste manual de costo por unidad (costos aún no definidos en el catálogo). Nullable a
    // propósito: mandar null lo "elimina" -- ver productForm.component.tsx / toNullableNumber.
    additionalCostPerUnit: costAmountSchema.nullable().optional(),
    image: imageInputSchema,
    translations: z.object({ en: productTranslationInputSchema.optional() }).optional(),
    // Recorrido guiado: cómo se obtiene el producto (PCT o desde bodega). Al crear, el producto nace en borrador.
    supplyRoute: z.enum(FULFILLMENT_ROUTES, { message: "productSetup.supplyRouteRequired" }).optional(),
})

export const updateProductSchema = createProductSchema.partial().extend({
    clientId: createProductSchema.shape.clientId,
})

export const responseProductSchema = baseCatalogSchema.extend({
    juice: z.object({ id: z.number().int() }).nullable().optional(),
    subCategoryId: z.number().int(),
    clientId: z.number().int(),
    // Solo lectura -- viene del include del backend (product.service.ts::CLIENT_INCLUDE), para
    // no tener que pedir el catálogo completo de clientes aparte en vistas de solo lectura.
    client: z.object({ id: z.number().int(), name: z.string() }).optional(),
    displayName: z.string(),
    urlSlug: z.string(),
    isOrganic: z.boolean(),
    additionalCostPerUnit: z.coerce.number().nullable(),
    imageUrl: z.string().nullable(),
    // null = producto anterior al recorrido guiado (se trata como completo).
    supplyRoute: z.enum(FULFILLMENT_ROUTES).nullable().optional(),
    setupStatus: z.enum(["draft", "complete"]).nullable().optional(),
    translations: z.array(z.object({
        language: z.string(),
        displayName: z.string(),
    })),
})

export type CreateProductInput = z.infer<typeof createProductSchema>
export type UpdateProductInput = z.infer<typeof updateProductSchema>
export type ProductResponse = z.infer<typeof responseProductSchema>

export const productListItemSchema = responseProductSchema.extend({
    productVariants: z.array(z.object({ id: z.number().int(), skuCode: z.string() })),
})
export type ProductListItem = z.infer<typeof productListItemSchema>
