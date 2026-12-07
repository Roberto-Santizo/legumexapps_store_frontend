import { z } from "zod"
import { baseCatalogSchema } from "@/shared/schema/baseCatalog.schema"
import { RAW_MATERIAL_ORIGINS } from "@/feature/rawMaterial/constant/rawMaterial.constant"
import { costAmountSchema } from "@/shared/schema/costPrecision"

const ingredientTypeEnum = z.enum(["fruit", "vegetable", "pulp", "other"])

const rawMaterialTranslationInputSchema = z.object({
    displayName: z.string().trim().max(120).optional(),
})

const originEnum = z.enum(RAW_MATERIAL_ORIGINS)

// costUnitId no es parte del input: el backend fija la libra; costPerUnit es costo por libra, también en una PCI
// (2026-12-04: precio, flete y aduana de importación se eliminaron; solo se captura el costo por libra).
const rawMaterialObject = z.object({
    code: z.string().trim().min(1).max(60),
    displayName: z.string().trim().min(1).max(120),
    ingredientType: ingredientTypeEnum,
    costPerUnit: costAmountSchema,
    origin: originEnum.optional(),
    translations: z.object({ en: rawMaterialTranslationInputSchema.optional() }).optional(),
})

export const createRawMaterialSchema = rawMaterialObject

export const updateRawMaterialSchema = rawMaterialObject.partial().extend({
    code: rawMaterialObject.shape.code,
    costPerUnit: rawMaterialObject.shape.costPerUnit,
})

export const responseRawMaterialSchema = baseCatalogSchema.extend({
    code: z.string(),
    displayName: z.string(),
    urlSlug: z.string(),
    ingredientType: ingredientTypeEnum,
    costPerUnit: z.coerce.number().nullable(),
    costUnitId: z.number().int().nullable(),
    translations: z.array(z.object({
        language: z.string(),
        displayName: z.string(),
    })),
    origin: originEnum.catch("plant"),
    // Presente cuando el costo lo calcula el módulo de Transformación de Materia Prima.
    transformation: z.object({ id: z.number().int() }).nullable().optional(),
})

export type CreateRawMaterialInput = z.infer<typeof createRawMaterialSchema>
export type UpdateRawMaterialInput = z.infer<typeof updateRawMaterialSchema>
export type RawMaterialResponse = z.infer<typeof responseRawMaterialSchema>
