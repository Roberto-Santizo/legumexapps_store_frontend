import { z } from "zod"
import { baseCatalogSchema } from "@/shared/schema/baseCatalog.schema"
import { decimalInputSchema } from "@/shared/schema/costPrecision"

// Países soportados por el cotizador: cada destino pertenece a uno solo, y el cliente filtra
// por país antes de elegir destino (ver quoteCalculatorForm.component.tsx).
const destinationCountryEnum = z.enum(["GT", "US"])

export const createDestinationSchema = z.object({
    displayName: z.string().trim().min(1).max(120),
    // Monto fijo en USD: la columna guarda 4 decimales; más se rechaza (mismo límite que el servidor).
    baseCost: decimalInputSchema({ scale: 4, max: 999_999.9999 }),
    country: destinationCountryEnum,
})

export const updateDestinationSchema = createDestinationSchema.partial()

export const responseDestinationSchema = baseCatalogSchema.extend({
    displayName: z.string(),
    // DECIMAL en Postgres: Sequelize lo devuelve como string en un SELECT normal, pero como
    // número tras un .update() -- z.coerce.number() acepta ambos formatos.
    baseCost: z.coerce.number(),
    country: destinationCountryEnum,
})

export type DestinationCountry = z.infer<typeof destinationCountryEnum>
export type CreateDestinationInput = z.infer<typeof createDestinationSchema>
export type UpdateDestinationInput = z.infer<typeof updateDestinationSchema>
export type DestinationResponse = z.infer<typeof responseDestinationSchema>
