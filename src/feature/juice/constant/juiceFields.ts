import { z } from "zod"
import * as schemas from "../schema/juice.schema"

export type JuiceField = { name: string; kind?: "number" | "client" | "reference" | "unit" | "image" | "subcategory"; step?: string; optional?: boolean; nullable?: boolean; maxLength?: number }
const text = (name: string, maxLength = 120): JuiceField => ({ name, maxLength })
const number = (name: string, step = "0.000000000001"): JuiceField => ({ name, kind: "number", step })
export const juiceFields: JuiceField[] = [text("code", 60), text("displayName"), { name: "clientId", kind: "client" }, { name: "image", kind: "image", optional: true }]
export const linkedJuiceFields: JuiceField[] = [{ name: "subCategoryId", kind: "subcategory" }, ...juiceFields]
const rawMaterialFields: JuiceField[] = [text("code", 60), text("displayName"), { name: "purchaseUnit", kind: "unit" }, number("yieldPoundsPerLiter", "0.000001"), number("costPerUnit")]

export type JuiceResource = { path: string; title: string; fields: JuiceField[]; create: z.ZodType; update: z.ZodType; response: z.ZodType<schemas.JuiceRow>; columns: string[]; referenceName?: string; referencePath?: string; referenceSchema?: z.ZodType<schemas.JuiceRow> }
export const rawMaterialsResource: JuiceResource = { path: "/admin/juices/raw-materials", title: "rawMaterials", fields: rawMaterialFields, create: schemas.rawMaterialInputSchema, update: schemas.rawMaterialInputSchema, response: schemas.rawMaterialResponseSchema, columns: ["code", "displayName", "purchaseUnit", "yieldPoundsPerLiter", "costPerUnit", "costPerLiter"] }
export const mixResource: JuiceResource = { path: "/admin/juices/mix", title: "recipe", fields: [{ name: "rawMaterialId", kind: "reference" }, number("percentage", "0.000001")], create: schemas.mixInputSchema, update: schemas.mixUpdateSchema, response: schemas.mixResponseSchema, columns: ["rawMaterialId", "percentage"], referenceName: "rawMaterialId", referencePath: rawMaterialsResource.path, referenceSchema: schemas.rawMaterialResponseSchema }
export const spicesResource: JuiceResource = { path: "/admin/juices/spices", title: "spices", fields: [{ name: "ingredientId", kind: "reference" }, number("gramsPerLiter", "0.000001")], create: schemas.spiceInputSchema, update: schemas.spiceUpdateSchema, response: schemas.spiceResponseSchema, columns: ["ingredientId", "gramsPerLiter"], referenceName: "ingredientId", referencePath: "/ingredients", referenceSchema: z.object({ id: z.number(), displayName: z.string(), isActive: z.boolean() }) }
