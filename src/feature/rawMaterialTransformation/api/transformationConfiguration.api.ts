import api from "@/shared/api/api"
import { handleApiError } from "@/shared/api/handleApiError"
import { isAxiosError } from "axios"
import { apiItemResponseSchema, apiPaginatedListResponseSchema, apiMutationResponseSchema } from "@/shared/schema/apiResponse.schema"
import { operationConfigurationResultSchema, operationOptionsSchema, operationRateResultSchema, transformationOutputSchema } from "@/feature/rawMaterialTransformation/schema/transformationOperation.schema"
import type { OperationConfigurationValues } from "@/feature/rawMaterialTransformation/schema/transformationOperation.schema"
import type { z } from "zod"
import type { operationRateSchema } from "@/feature/rawMaterialTransformation/schema/transformationOperation.schema"

const BASE = "/transformation-configurations"
export async function getOperationOptionsAPI(identity?: { sourceCode: string; targetCode: string }) {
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
export async function getOperationConfigurationsPaginatedAPI(params: { page: number; search: string }) {
    try { return apiPaginatedListResponseSchema(operationConfigurationResultSchema).parse((await api.get(BASE, { params })).data) }
    catch (error) { handleApiError(error) }
}
export async function getOperationConfigurationAPI(id: number) {
    try { return apiItemResponseSchema(operationConfigurationResultSchema).parse((await api.get(`${BASE}/${id}`)).data).data }
    catch (error) { handleApiError(error) }
}
export async function saveOperationConfigurationAPI(values: OperationConfigurationValues, id?: number) {
    try { return apiMutationResponseSchema(operationConfigurationResultSchema).parse((await (id ? api.put(`${BASE}/${id}`, values) : api.post(BASE, values))).data) }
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

