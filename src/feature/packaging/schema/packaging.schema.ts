import { z } from "zod"
import { baseCatalogSchema } from "@/shared/schema/baseCatalog.schema"
import { packagingUnitCostSchema, packagingVolumePricingFields, validatePackagingVolumePricing } from "./packagingVolumePricing.schema"

const packagingRoleEnum = z.enum(["unit", "intermediate", "pallet"])

const packagingFields = z.object({
    // Only specific materials carry a user code (the field is shown only for them); generic ones get GEN-XXX-NNNN.
    code: z.string().trim().min(1).max(60).optional(),
    displayName: z.string().trim().min(1).max(80),
    displayNameEn: z.string().trim().max(80).nullable().optional(),
    packagingRole: packagingRoleEnum,
    classification: z.enum(["specific", "generic"]),
    // Chosen for pallet materials; unit and intermediate ones get theirs from the level. The catalog keeps no
    // consumption: the formula sets per-box quantities and the Kit de paletizado its per-pallet ones.
    materialType: z.enum(["CAJA", "TARIMA", "ESQUINERO", "STRETCH", "OTRO"]).optional(),

    unitCost: packagingUnitCostSchema,
    ...packagingVolumePricingFields,
})

export const createPackagingSchema = packagingFields.extend({ displayNameEn: z.string().trim().min(1).max(80) }).superRefine(validatePackagingVolumePricing)
export const updatePackagingSchema = packagingFields.partial().extend({
    classification: packagingFields.shape.classification.optional(),
    isActive: z.boolean().optional(),
    packagingRole: packagingFields.shape.packagingRole,
    unitCost: packagingFields.shape.unitCost,
}).superRefine(validatePackagingVolumePricing)

export const responsePackagingSchema = baseCatalogSchema.extend({
    code: z.string(),
    displayName: z.string(),
    displayNameEn: z.string().nullable().optional(),
    packagingRole: packagingRoleEnum,
    classification: z.enum(["specific", "generic"]),
    unitCost: z.coerce.number().nullable(),
    ...packagingVolumePricingFields,
    materialType: z.enum(["INDIVIDUAL", "INTERMEDIO", "CAJA", "TARIMA", "ESQUINERO", "STRETCH", "OTRO"]),
})

export type CreatePackagingInput = z.infer<typeof createPackagingSchema>
export type UpdatePackagingInput = z.infer<typeof updatePackagingSchema>
export type PackagingResponse = z.infer<typeof responsePackagingSchema>
