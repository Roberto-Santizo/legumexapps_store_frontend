import api from "@/shared/api/api"
import { handleApiError } from "@/shared/api/handleApiError"
import { apiItemResponseSchema, apiMutationResponseSchema, apiPaginatedListResponseSchema } from "@/shared/schema/apiResponse.schema"
import { lineCapacitySavedSchema, lineCapacitySchema } from "@/feature/rawMaterialTransformation/schema/transformationOperation.schema"
import type { LineCapacityFormValues } from "@/feature/rawMaterialTransformation/schema/transformationOperation.schema"

const BASE = "/line-capacities"

export async function getLineCapacitiesAPI(params: { page: number; search?: string; sourceCode?: string }) {
    try {
        const { data } = await api.get(BASE, { params: { page: params.page, search: params.search?.trim() || undefined, sourceCode: params.sourceCode || undefined } })
        return apiPaginatedListResponseSchema(lineCapacitySchema).parse(data)
    } catch (error) { handleApiError(error) }
}
// Todos los rendimientos de una materia prima de origen (sin paginar): los usa el editor de parámetros.
export async function getLineCapacitiesForSourceAPI(sourceCode: string) {
    try { return apiItemResponseSchema(lineCapacitySchema.array()).parse((await api.get(BASE, { params: { sourceCode } })).data).data }
    catch (error) { handleApiError(error) }
}
export async function getLineCapacityAPI(id: number) {
    try { return apiItemResponseSchema(lineCapacitySchema).parse((await api.get(`${BASE}/${id}`)).data).data }
    catch (error) { handleApiError(error) }
}
export async function createLineCapacityAPI(values: LineCapacityFormValues) {
    try { return apiMutationResponseSchema(lineCapacitySavedSchema).parse((await api.post(BASE, values)).data) }
    catch (error) { handleApiError(error) }
}
// Origen, plantilla y etapa son la identidad del rendimiento: no cambian al editar.
export async function updateLineCapacityAPI(id: number, values: Pick<LineCapacityFormValues, "inputState" | "capacityLbPerHour" | "isActive"> & { expectedVersion: number }) {
    try { return apiMutationResponseSchema(lineCapacitySavedSchema).parse((await api.put(`${BASE}/${id}`, values)).data) }
    catch (error) { handleApiError(error) }
}
