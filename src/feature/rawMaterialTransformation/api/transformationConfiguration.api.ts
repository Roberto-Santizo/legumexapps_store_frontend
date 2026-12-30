import api from "@/shared/api/api"
import { handleApiError } from "@/shared/api/handleApiError"
import { isAxiosError } from "axios"
import { apiItemResponseSchema, apiMutationResponseSchema } from "@/shared/schema/apiResponse.schema"
import { operationOptionsSchema, operationRateResultSchema, transformationOutputSchema } from "@/feature/rawMaterialTransformation/schema/transformationOperation.schema"
import { routeOutputPreviewSchema, routeOutputSavedSchema } from "@/feature/rawMaterialTransformation/schema/rawMaterialTransformation.schema"
import type { RouteOutputPayload } from "@/feature/rawMaterialTransformation/schema/rawMaterialTransformation.schema"
import type { z } from "zod"
import type { operationRateSchema } from "@/feature/rawMaterialTransformation/schema/transformationOperation.schema"

const BASE = "/transformation-configurations"
// Ruta de un producto: se busca por su código de salida (una ruta por producto); el origen es opcional.
export async function getOperationOptionsAPI(identity: { sourceCode?: string; targetCode: string }) {
    try { return apiItemResponseSchema(operationOptionsSchema).parse((await api.get(`${BASE}/options`, { params: identity })).data).data }
    catch (error) { handleApiError(error) }
}
export async function getTransformationOutputsAPI(sourceCode: string) {
    try { return apiItemResponseSchema(transformationOutputSchema.array()).parse((await api.get(`${BASE}/outputs`, { params: { sourceCode } })).data).data }
    catch (error) { handleApiError(error) }
}
export async function getOperationMaintenanceOptionsAPI() {
    try { return apiItemResponseSchema(operationOptionsSchema).parse((await api.get(`${BASE}/maintenance-options`)).data).data }
    catch (error) { handleApiError(error) }
}
// Ruta + MP procesada en un solo paso (2026-12-29): la vista previa recorre el mismo camino del guardado y lo revierte.
const withOutputPath = (routeId?: number) => `${BASE}${routeId ? `/${routeId}` : ""}/with-output`
export async function previewRouteOutputAPI(payload: RouteOutputPayload, routeId?: number) {
    try { return apiItemResponseSchema(routeOutputPreviewSchema).parse((await api.post(`${withOutputPath(routeId)}/preview`, payload)).data).data }
    catch (error) { handleApiError(error) }
}
export async function saveRouteOutputAPI(payload: RouteOutputPayload, routeId?: number) {
    try { return apiMutationResponseSchema(routeOutputSavedSchema).parse((await (routeId ? api.put(withOutputPath(routeId), payload) : api.post(withOutputPath(), payload))).data) }
    catch (error) { handleApiError(error) }
}
export async function getOperationRateAPI() {
    try { return apiItemResponseSchema(operationRateResultSchema.nullable()).parse((await api.get(`${BASE}/rate`)).data).data }
    catch (error) { handleApiError(error) }
}
// El servidor exige confirmar un cambio de tasa mayor al umbral (409 + code). La pantalla lo detecta con este
// error para mostrar el diálogo y reenviar, en vez de quedarse solo con un aviso.
export class RateLargeChangeError extends Error {}

export async function saveOperationRateAPI(values: z.infer<typeof operationRateSchema>) {
    try { return apiMutationResponseSchema(operationRateResultSchema).parse((await api.put(`${BASE}/rate`, values)).data) }
    catch (error) {
        if (isAxiosError<{ code?: unknown; message?: string }>(error) && error.response?.status === 409 && error.response.data?.code === "transformation_rate_large_change") {
            throw new RateLargeChangeError(error.response.data.message ?? "")
        }
        handleApiError(error)
    }
}
