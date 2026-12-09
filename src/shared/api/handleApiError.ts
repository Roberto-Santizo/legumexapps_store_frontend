import { isAxiosError } from "axios"
import { ZodError } from "zod"
import { FrontendI18nError } from "@/shared/i18n/frontendI18nError"
import i18n from "@/shared/i18n/i18n"
import type { ApiMessageResponse } from "../schema/apiResponse.schema"

// Texto del error del servidor. Si la respuesta no trae "message" (un 404 de una ruta que el backend no conoce, una
// página HTML de un proxy), se usa uno propio: el usuario nunca debe ver un recuadro de error vacío.
export function apiErrorMessage(response: { status: number; data?: unknown }): string {
    const message = (response.data as { message?: unknown } | undefined)?.message
    if (typeof message === "string" && message.trim()) return message
    return response.status === 404 ? i18n.t("errors.server_route_missing") : i18n.t("errors.server_status", { status: response.status })
}

export function handleApiError(error: unknown): never {
    if (isAxiosError<ApiMessageResponse>(error) && error.response) {
        if (import.meta.env.DEV) console.error("[handleApiError] respuesta de error del API:", error.response.status, error.response.data)
        throw new Error(apiErrorMessage(error.response))
    }

    if (isAxiosError(error) && !error.response) {
        if (error.code === "ERR_NETWORK") throw new FrontendI18nError("errors.network", () => i18n.t("errors.network"))
        if (error.code === "ECONNABORTED" || error.code === "ETIMEDOUT") throw new FrontendI18nError("errors.timeout", () => i18n.t("errors.timeout"))
    }

    if (error instanceof ZodError) {
        // Log en dev: el usuario ve un mensaje genérico y, sin esto, un body que no cumple el schema
        // fallaba sin ninguna pista en la consola.
        if (import.meta.env.DEV) console.error("[handleApiError] respuesta no coincide con el schema esperado:", error)
        throw new FrontendI18nError("errors.unexpected_response", () => i18n.t("errors.unexpected_response"))
    }

    if (import.meta.env.DEV) console.error("[handleApiError] error inesperado:", error)
    throw error
}
