import { isAxiosError } from "axios"
import api from "@/shared/api/api"
import { handleApiError } from "@/shared/api/handleApiError"
import type { CalculateQuoteInput } from "@/feature/quote/schema/quote.schema"

// Hoja técnica de costos (.xlsx) del cálculo del cotizador interno. Solo con el permiso quotes:technicalSheet.
export async function downloadTechnicalSheetAPI(input: CalculateQuoteInput): Promise<{ blob: Blob; fileName: string }> {
    try {
        const response = await api.post<Blob>("/technical-sheets", input, { responseType: "blob" })
        const disposition = String(response.headers["content-disposition"] ?? "")
        const fileName = /filename="([^"]+)"/.exec(disposition)?.[1] ?? `hoja-tecnica-costos-${new Date().toISOString().slice(0, 10)}.xlsx`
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
