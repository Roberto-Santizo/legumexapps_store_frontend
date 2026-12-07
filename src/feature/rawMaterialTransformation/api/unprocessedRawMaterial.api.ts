import api from "@/shared/api/api"
import { handleApiError } from "@/shared/api/handleApiError"
import { apiItemResponseSchema, apiMutationResponseSchema, apiPaginatedListResponseSchema } from "@/shared/schema/apiResponse.schema"
import { unprocessedRawMaterialSchema, unprocessedRawMaterialUpdateResultSchema } from "@/feature/rawMaterialTransformation/schema/unprocessedRawMaterial.schema"
import type { UnprocessedRawMaterialFormValues } from "@/feature/rawMaterialTransformation/schema/unprocessedRawMaterial.schema"

const BASE = "/unprocessed-raw-materials"
const paginatedSchema = apiPaginatedListResponseSchema(unprocessedRawMaterialSchema)

export async function getUnprocessedRawMaterialsAPI(params: { page: number; limit?: number; search?: string }) {
    try {
        const { data } = await api.get(BASE, { params: { page: params.page, limit: params.limit, search: params.search?.trim() || undefined } })
        return paginatedSchema.parse(data)
    } catch (error) {
        handleApiError(error)
    }
}

export async function getUnprocessedRawMaterialAPI(id: number) {
    try {
        return apiItemResponseSchema(unprocessedRawMaterialSchema).parse((await api.get(`${BASE}/${id}`)).data)
    } catch (error) {
        handleApiError(error)
    }
}

export async function createUnprocessedRawMaterialAPI(values: UnprocessedRawMaterialFormValues) {
    try {
        return apiMutationResponseSchema(unprocessedRawMaterialSchema).parse((await api.post(BASE, values)).data)
    } catch (error) {
        handleApiError(error)
    }
}

// El código no viaja: es fijo. expectedUpdatedAt detecta si otra persona guardó antes (409).
export async function updateUnprocessedRawMaterialAPI(id: number, values: Omit<UnprocessedRawMaterialFormValues, "code"> & { expectedUpdatedAt: string }) {
    try {
        return apiMutationResponseSchema(unprocessedRawMaterialUpdateResultSchema).parse((await api.put(`${BASE}/${id}`, values)).data)
    } catch (error) {
        handleApiError(error)
    }
}
