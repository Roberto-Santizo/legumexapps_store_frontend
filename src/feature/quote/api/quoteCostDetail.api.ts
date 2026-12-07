import api from "@/shared/api/api"
import { handleApiError } from "@/shared/api/handleApiError"
import { apiItemResponseSchema } from "@/shared/schema/apiResponse.schema"
import { quoteCostDetailSchema } from "@/feature/quote/schema/quoteCostDetail.schema"
import type { QuoteDocumentLine } from "@/feature/quote/schema/quote.schema"

// Filas de la hoja técnica de una cotización ya calculada (vista previa o guardada). Solo lee: no recalcula.
export async function getQuoteCostDetailAPI(calculation: QuoteDocumentLine) {
    try {
        const { data } = await api.post("/technical-sheets/rows", { calculation })
        return apiItemResponseSchema(quoteCostDetailSchema).parse(data).data
    } catch (error) {
        handleApiError(error)
    }
}
