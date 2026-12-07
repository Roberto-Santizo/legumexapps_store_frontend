import api from "@/shared/api/api"
import { handleApiError } from "@/shared/api/handleApiError"
import { apiItemResponseSchema, apiMutationResponseSchema } from "@/shared/schema/apiResponse.schema"
import { repackingCapacitySchema } from "@/feature/rawMaterialTransformation/schema/repackingCapacity.schema"
import type { RepackingCapacityFormValues } from "@/feature/rawMaterialTransformation/schema/repackingCapacity.schema"

const BASE = "/repacking-capacities"

export async function getRepackingCapacitiesAPI() {
    try { return apiItemResponseSchema(repackingCapacitySchema.array()).parse((await api.get(BASE)).data).data }
    catch (error) { handleApiError(error) }
}
export async function createRepackingCapacityAPI(values: RepackingCapacityFormValues) {
    try { return apiMutationResponseSchema(repackingCapacitySchema).parse((await api.post(BASE, values)).data) }
    catch (error) { handleApiError(error) }
}
export async function updateRepackingCapacityAPI(id: number, values: RepackingCapacityFormValues & { expectedVersion: number }) {
    try { return apiMutationResponseSchema(repackingCapacitySchema).parse((await api.put(`${BASE}/${id}`, values)).data) }
    catch (error) { handleApiError(error) }
}
