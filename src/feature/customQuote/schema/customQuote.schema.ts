import { z } from "zod"
import { DELIVERY_TERMS } from "@/feature/product/constant/deliveryTerm.constant"
import { quoteLineSchema, representativeQuoteLineSchema } from "@/feature/quote/schema/quote.schema"
import { catalogSnapshotSchema } from "./catalogSnapshot.schema"

// Espejo de backend features/customQuote (catálogo, request y respuesta). Los DECIMAL del catálogo
// ya llegan como número, así que acá son z.number() estrictos.

// Persisted configuration shared by legacy requests and catalog-based quotes.

const packagingConfigurationSchema = z.object({
    // null: tarima, esquinero y stretch del kit estándar de palet; vienen del catálogo, no de una opción de la configuración.
    packagingOptionId: z.number().int().nullable(),
    packagingId: z.number().int(),
    optionGroup: z.string().nullable(),
    quantity: z.number().nullable(),
    quantityBasis: z.string().nullable(),
})

export const customQuoteConfigurationSchema = z.object({
    deliveryTerm: z.enum(DELIVERY_TERMS).optional(),
    snapshot: catalogSnapshotSchema.optional(),
    subCategoryId: z.number().int(),
    presentationId: z.number().int(),
    requestedPallets: z.number().int(),
    destinationId: z.number().int().nullable(),
    rawMaterialMix: z.array(z.object({ rawMaterialId: z.number().int(), percentage: z.number() })),
    ingredients: z.array(z.object({ ingredientId: z.number().int(), gramsPerUnit: z.number() })),
    pallet: z.object({
        boxesPerPallet: z.number().int(),
        bagsPerBox: z.number().int(),
        unitsPerIntermediatePackage: z.number().int().nullable(),
    }),
    packaging: z.object({
        unit: z.array(packagingConfigurationSchema),
        intermediate: z.array(packagingConfigurationSchema),
        pallet: z.array(packagingConfigurationSchema),
    }),
})

// Lo propio de una cotización a la medida, sobre la línea cotizada compartida (misma que un producto
// definido, sin productVariantId).
const customQuoteFields = {
    subCategoryId: z.number().int(),
    presentationId: z.number().int(),
    bagsPerBox: z.number().int(),
    unitsPerIntermediatePackage: z.number().int().nullable(),
    configuration: customQuoteConfigurationSchema,
}

// Lo que recibe el representante: sin ningún monto (precio pendiente de la revisión gerencial).
export const representativeCustomQuoteCalculationSchema = representativeQuoteLineSchema.extend(customQuoteFields)

// Admin: con montos.
export const customQuoteCalculationSchema = quoteLineSchema.extend(customQuoteFields)

export type RepresentativeCustomQuoteCalculation = z.infer<typeof representativeCustomQuoteCalculationSchema>
