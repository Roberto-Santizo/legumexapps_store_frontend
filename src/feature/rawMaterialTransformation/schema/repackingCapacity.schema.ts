import { z } from "zod"
import { decimalInputSchema } from "@/shared/schema/costPrecision"

// Rendimiento de reempaque: lb/h que procesa la plantilla de reempaque en una presentación (null = general,
// para las presentaciones sin uno propio). Lo usa la cotización cuando el producto sale desde bodega.
export const repackingCapacitySchema = z.object({
    id: z.number().int(),
    template: z.object({ id: z.number().int(), code: z.string(), displayName: z.string(), isActive: z.boolean(), lineName: z.string(), hourlyCostGtq: z.coerce.number() }),
    presentation: z.object({ id: z.number().int(), displayLabel: z.string() }).nullable(),
    capacityLbPerHour: z.number(),
    isProvisional: z.boolean(),
    isActive: z.boolean(),
    revision: z.number().int(),
    updatedAt: z.string(),
})

// presentationId "" en el select = general (null). Mismo tope que el backend.
export const repackingCapacityFormSchema = z.object({
    templateId: z.number({ message: "lineCapacity.repacking.templateRequired" }).int().positive(),
    presentationId: z.number().int().positive().nullable(),
    capacityLbPerHour: z.number({ message: "lineCapacity.repacking.capacityRequired" }).pipe(decimalInputSchema({ scale: 4, max: 1_000_000_000, positive: true })),
    isProvisional: z.boolean(),
    isActive: z.boolean(),
})

export type RepackingCapacity = z.infer<typeof repackingCapacitySchema>
export type RepackingCapacityFormValues = z.infer<typeof repackingCapacityFormSchema>
