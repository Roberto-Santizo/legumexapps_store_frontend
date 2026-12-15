import { z } from "zod"
import { FULFILLMENT_ROUTES } from "@/feature/product/constant/fulfillmentRoute.constant"

// Recorrido guiado del producto (GET /products/:id/setup). Mismo orden de pasos que el backend: la presentación (SKU)
// va antes de la receta porque la receta se captura en libras por caja (2026-12-10).
export const PRODUCT_SETUP_STEPS = ["product", "presentation", "rawMaterials", "ingredients", "packaging", "repacking", "summary"] as const
export type ProductSetupStep = (typeof PRODUCT_SETUP_STEPS)[number]

const route = z.enum(FULFILLMENT_ROUTES)
const issueSchema = z.object({ code: z.string(), sku: z.string().optional(), total: z.number().optional(),
    totalPounds: z.number().optional(), boxPounds: z.number().optional() })

const repackingSchema = z.discriminatedUnion("status", [
    z.object({ status: z.literal("not_applicable") }),
    z.object({ status: z.literal("ready"), templateCode: z.string(), templateName: z.string(), capacityLbPerHour: z.number(),
        valueUsdPerPound: z.number(), isProvisional: z.boolean(), general: z.boolean(),
        // true = rendimiento de la línea con el SKU de este producto (archivo de planta); falta en respuestas anteriores.
        bySku: z.boolean().optional() }),
    z.object({ status: z.literal("missing"), code: z.string() }),
])

export const productSetupSchema = z.object({
    productId: z.number().int(),
    displayName: z.string(),
    supplyRoute: route.nullable(),
    setupStatus: z.enum(["draft", "complete"]).nullable(),
    isJuice: z.boolean(),
    hasImportedRawMaterial: z.boolean(),
    complete: z.boolean(),
    currentStep: z.enum(PRODUCT_SETUP_STEPS),
    steps: z.array(z.object({ key: z.enum(PRODUCT_SETUP_STEPS), status: z.enum(["done", "pending", "optional", "not_applicable"]), issues: z.array(issueSchema) })),
    rawMaterials: z.array(z.object({
        id: z.number().int(), rawMaterialId: z.number().int(), code: z.string(), displayName: z.string(),
        poundsPerBox: z.number(), percentage: z.number(),
        origin: z.enum(["plant", "imported"]), isActive: z.boolean(),
        transformation: z.object({ id: z.number().int(), revision: z.number().int(), sourceCode: z.string(), sourceName: z.string() }).nullable(),
    })),
    ingredientCount: z.number().int(),
    variants: z.array(z.object({
        id: z.number().int(), skuCode: z.string(),
        presentation: z.object({ id: z.number().int(), displayLabel: z.string(), netWeightGrams: z.number() }).nullable(),
        bagsPerBox: z.number().optional(),
        defaultFulfillmentRoute: route, fulfillmentRoute: route, fulfillmentSource: z.enum(["sku", "imported"]),
        packaging: z.object({ unit: z.number().int(), intermediate: z.number().int(), pallet: z.number().int(), usesPalletKit: z.boolean() }),
        repacking: repackingSchema,
    })),
})

export type ProductSetup = z.infer<typeof productSetupSchema>
export type ProductSetupIssue = z.infer<typeof issueSchema>
export type ProductSetupVariant = ProductSetup["variants"][number]
