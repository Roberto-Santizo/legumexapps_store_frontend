import { z } from "zod"

// Desglose de una cotización en las filas de la hoja técnica de costos (backend technicalSheet): lo usan la tabla de
// costos del cotizador interno, las cotizaciones guardadas y la revisión gerencial. rows null = no se pudo desglosar.
export const quoteCostRowSchema = z.object({
    rubro: z.string(), code: z.string(), name: z.string(), resourceType: z.string(),
    quantity: z.number(), unit: z.string(), currency: z.enum(["USD", "GTQ"]), unitCost: z.number(),
    finishedUnits: z.number(), finishedUnit: z.string(), rate: z.number().nullable(), emphasis: z.boolean().optional(),
    usdPerPound: z.number(),
})
export const quoteCostDetailSchema = z.object({ totalPounds: z.number(), totalCost: z.number(), rows: z.array(quoteCostRowSchema).nullable() })

export type QuoteCostRow = z.infer<typeof quoteCostRowSchema>
export type QuoteCostDetail = z.infer<typeof quoteCostDetailSchema>
