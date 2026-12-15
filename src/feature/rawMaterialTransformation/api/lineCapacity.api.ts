import api from "@/shared/api/api"
import { getBulkImportTemplate, postBulkImportPreviewFile } from "@/shared/api/bulkImport.api"
import { handleApiError } from "@/shared/api/handleApiError"
import { apiItemResponseSchema, apiMutationResponseSchema, apiPaginatedListResponseSchema } from "@/shared/schema/apiResponse.schema"
import { lineCapacitySavedSchema, lineCapacitySchema } from "@/feature/rawMaterialTransformation/schema/transformationOperation.schema"
import type { LineCapacityInput, LineCapacityUpdate } from "@/feature/rawMaterialTransformation/schema/transformationOperation.schema"
import { lineCapacityImportPreviewSchema, lineCapacityImportResultSchema } from "@/feature/rawMaterialTransformation/schema/lineCapacityImport.schema"

const BASE = "/line-capacities"

export async function getLineCapacitiesAPI(params: { page: number; search?: string; skuCode?: string }) {
    try {
        const { data } = await api.get(BASE, { params: { page: params.page, search: params.search?.trim() || undefined, skuCode: params.skuCode || undefined } })
        return apiPaginatedListResponseSchema(lineCapacitySchema).parse(data)
    } catch (error) { handleApiError(error) }
}
// Todos los rendimientos de un SKU de salida (sus líneas, sin paginar): los usa el editor de rutas.
export async function getLineCapacitiesForSkuAPI(skuCode: string) {
    try { return apiItemResponseSchema(lineCapacitySchema.array()).parse((await api.get(BASE, { params: { skuCode } })).data).data }
    catch (error) { handleApiError(error) }
}
export async function getLineCapacityAPI(id: number) {
    try { return apiItemResponseSchema(lineCapacitySchema).parse((await api.get(`${BASE}/${id}`)).data).data }
    catch (error) { handleApiError(error) }
}
export async function createLineCapacityAPI(values: LineCapacityInput) {
    try { return apiMutationResponseSchema(lineCapacitySavedSchema).parse((await api.post(BASE, values)).data) }
    catch (error) { handleApiError(error) }
}
// Línea y SKU son la identidad del rendimiento: no cambian al editar.
export async function updateLineCapacityAPI(id: number, values: LineCapacityUpdate) {
    try { return apiMutationResponseSchema(lineCapacitySavedSchema).parse((await api.put(`${BASE}/${id}`, values)).data) }
    catch (error) { handleApiError(error) }
}

// Carga del archivo de rendimientos de planta (LINEA | CODIGO LINEA | CODIGO SKU | PRODUCTO | RENDIMIENTO).
export const downloadLineCapacitiesWorkbookAPI = () => getBulkImportTemplate(`${BASE}/bulk/export`)
export async function previewLineCapacitiesBulkAPI(file: File) {
    return apiItemResponseSchema(lineCapacityImportPreviewSchema).parse(await postBulkImportPreviewFile(`${BASE}/bulk/preview`, file)).data
}
export async function confirmLineCapacitiesBulkAPI(file: File, previewHash: string) {
    return apiMutationResponseSchema(lineCapacityImportResultSchema).parse(await postBulkImportPreviewFile(`${BASE}/bulk/confirm`, file, previewHash))
}
