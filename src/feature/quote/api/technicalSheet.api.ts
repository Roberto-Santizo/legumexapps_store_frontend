import { isAxiosError } from "axios"
import type { AxiosResponse } from "axios"
import api from "@/shared/api/api"
import { handleApiError } from "@/shared/api/handleApiError"
import type { CalculateQuoteInput } from "@/feature/quote/schema/quote.schema"

// Hoja técnica de costos (.xlsx). Solo con el permiso quotes:technicalSheet.
async function downloadWorkbook(request: () => Promise<AxiosResponse<Blob>>, fallbackName: string): Promise<{ blob: Blob; fileName: string }> {
    try {
        const response = await request()
        const disposition = String(response.headers["content-disposition"] ?? "")
        const fileName = /filename="([^"]+)"/.exec(disposition)?.[1] ?? fallbackName
        return { blob: response.data, fileName }
    } catch (error) {
        // Con responseType blob, el JSON de error también llega como Blob.
        if (isAxiosError(error) && error.response?.data instanceof Blob) {
            let message: unknown
            try { message = JSON.parse(await error.response.data.text()).message } catch { /* Mensaje genérico. */ }
            if (typeof message === "string" && message) throw new Error(message)
        }
        handleApiError(error)
        throw error
    }
}

// Del cálculo del cotizador interno.
export function downloadTechnicalSheetAPI(input: CalculateQuoteInput): Promise<{ blob: Blob; fileName: string }> {
    return downloadWorkbook(() => api.post<Blob>("/technical-sheets", input, { responseType: "blob" }), `hoja-tecnica-costos-${new Date().toISOString().slice(0, 10)}.xlsx`)
}

// De una cotización guardada (Admin → Cotizaciones): el servidor la arma con lo que la cotización congeló al guardarse.
export function downloadSavedQuoteTechnicalSheetAPI(quoteId: number): Promise<{ blob: Blob; fileName: string }> {
    return downloadWorkbook(() => api.get<Blob>(`/technical-sheets/quotes/${quoteId}`, { responseType: "blob" }), `hoja-tecnica-costos-cotizacion-${quoteId}.xlsx`)
}
