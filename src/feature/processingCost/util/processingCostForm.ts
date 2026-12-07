import type { ProcessingCostResponse, UpdateProcessingCostInput } from "../schema/processingCost.schema"

export function toProcessingCostFormValues(processingCost: ProcessingCostResponse): UpdateProcessingCostInput {
    const englishTranslation = processingCost.translations.find(translation => translation.language === "en")
    return {
        displayName: processingCost.displayName,
        isActive: processingCost.isActive,
        reason: "",
        value: processingCost.currency === "GTQ" && processingCost.valueGtq != null ? Number(processingCost.valueGtq) : Number(processingCost.value),
        calculationType: processingCost.calculationType,
        currency: processingCost.currency,
        code: processingCost.code ?? "",
        costType: processingCost.costType,
        translations: {
            en: { displayName: englishTranslation?.displayName ?? "" },
        },
    }
}
