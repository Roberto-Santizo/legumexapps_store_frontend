import type { RawMaterialResponse, UpdateRawMaterialInput } from "@/feature/rawMaterial/schema/rawMaterial.schema"

export function toRawMaterialFormValues(rawMaterial: RawMaterialResponse): Partial<UpdateRawMaterialInput> {
    const englishTranslation = rawMaterial.translations.find(translation => translation.language === "en")
    return {
        code: rawMaterial.code,
        displayName: rawMaterial.displayName,
        ingredientType: rawMaterial.ingredientType,
        costPerUnit: rawMaterial.costPerUnit ?? undefined,
        origin: rawMaterial.origin,
        translations: { en: { displayName: englishTranslation?.displayName ?? "" } },
    }
}
