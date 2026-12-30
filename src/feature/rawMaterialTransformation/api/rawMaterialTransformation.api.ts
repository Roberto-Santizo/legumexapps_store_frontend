import api from "@/shared/api/api"
import { getBulkImportTemplate, postBulkImportPreviewFile } from "@/shared/api/bulkImport.api"
import { handleApiError } from "@/shared/api/handleApiError"
import { apiItemResponseSchema, apiListResponseSchema, apiMutationResponseSchema, apiPaginatedListResponseSchema } from "@/shared/schema/apiResponse.schema"
import {
    transformationDetailSchema,
    transformationListItemSchema,
    transformationRevisionSchema,
} from "@/feature/rawMaterialTransformation/schema/rawMaterialTransformation.schema"
import { transformationImportPreviewSchema, transformationImportResultSchema } from "@/feature/rawMaterialTransformation/schema/transformationImport.schema"

const BASE = "/raw-material-transformations"
const paginatedListSchema = apiPaginatedListResponseSchema(transformationListItemSchema)
const detailResponseSchema = apiItemResponseSchema(transformationDetailSchema)
const mutationResponseSchema = apiMutationResponseSchema(transformationDetailSchema)

export async function getTransformationsPaginatedAPI(params: { page: number; limit?: number; search?: string }) {
    try {
        const { data } = await api.get(BASE, { params: { page: params.page, limit: params.limit, search: params.search || undefined } })
        return paginatedListSchema.parse(data)
    } catch (error) {
        handleApiError(error)
    }
}

export async function getTransformationByIdAPI(id: number) {
    try {
        const { data } = await api.get(`${BASE}/${id}`)
        return detailResponseSchema.parse(data)
    } catch (error) {
        handleApiError(error)
    }
}

export async function getTransformationRevisionsAPI(id: number) {
    try {
        const { data } = await api.get(`${BASE}/${id}/revisions`)
        return apiListResponseSchema(transformationRevisionSchema).parse(data).data
    } catch (error) {
        handleApiError(error)
    }
}

export async function recalculateTransformationAPI(id: number) {
    try {
        const { data } = await api.post(`${BASE}/${id}/recalculate`)
        return mutationResponseSchema.parse(data)
    } catch (error) {
        handleApiError(error)
    }
}

// Excel de Transformaciones (paso 3 de la Carga de Producción): una fila por producto con su origen, las líneas de cada
// etapa y el flete. La vista previa ejecuta la carga y la revierte; confirmar exige el mismo archivo y su hash.
export const downloadTransformationsWorkbookAPI = () => getBulkImportTemplate(`${BASE}/bulk/export`)

export async function previewTransformationsBulkAPI(file: File) {
    return apiItemResponseSchema(transformationImportPreviewSchema).parse(await postBulkImportPreviewFile(`${BASE}/bulk/preview`, file)).data
}

export async function confirmTransformationsBulkAPI(file: File, previewHash: string) {
    return apiMutationResponseSchema(transformationImportResultSchema).parse(await postBulkImportPreviewFile(`${BASE}/bulk/confirm`, file, previewHash))
}
