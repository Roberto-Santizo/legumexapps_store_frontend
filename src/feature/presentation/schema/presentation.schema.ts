import { fitsScale } from "@/shared/schema/costPrecision"
import { z } from "zod"
import { baseCatalogSchema } from "@/shared/schema/baseCatalog.schema"
import { decimalInputSchema } from "@/shared/schema/costPrecision"

export const createPresentationSchema = z.object({
    displayLabel: z.string().trim().min(1).max(40),
    netVolumeMl: z.number().positive().max(99999999999.999).multipleOf(0.001).refine(value => fitsScale(value, 3), { message: "errors.zod.tooManyDigits" }).nullable().optional(),
    // Requerido: es el peso físico real de la presentación y alimenta directo el cálculo de %
    // en productos personalizables. Sin este dato el cálculo no puede convertir % -> gramos.
    // 6 decimales (2026-12-28), igual que la columna DECIMAL(14,6): 16 oz son exactamente 453.59237 g; con 2
    // decimales quedaban en 453.59 y las libras del pedido no cuadraban.
    netWeightGrams: decimalInputSchema({ scale: 6, max: 99_999_999.999999, positive: true }),
})

// .partial() salvo netWeightGrams -- no puede quedar vacío ni siquiera al editar una
// presentación existente.
export const updatePresentationSchema = createPresentationSchema.partial().extend({
    netWeightGrams: createPresentationSchema.shape.netWeightGrams,
})

export const responsePresentationSchema = baseCatalogSchema.extend({
    displayLabel: z.string(),
    netVolumeMl: z.coerce.number().nullable().optional(),
    // DECIMAL en Postgres: Sequelize lo devuelve como string en un SELECT normal, pero como
    // número tras un .update() -- z.coerce.number() acepta ambos formatos.
    netWeightGrams: z.coerce.number().nullable(),
})

export type CreatePresentationInput = z.infer<typeof createPresentationSchema>
export type UpdatePresentationInput = z.infer<typeof updatePresentationSchema>
export type PresentationResponse = z.infer<typeof responsePresentationSchema>
