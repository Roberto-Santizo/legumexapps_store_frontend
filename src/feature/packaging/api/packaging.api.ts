import api from "@/shared/api/api"
import { handleApiError } from "@/shared/api/handleApiError"
import { apiItemResponseSchema, apiListResponseSchema, apiMutationResponseSchema, apiPaginatedListResponseSchema } from "@/shared/schema/apiResponse.schema"
import { getBulkImportTemplate, postBulkImportFile, postBulkImportPreviewFile } from "@/shared/api/bulkImport.api"
import { packagingCostUpdatePreviewSchema, packagingCostUpdateResultSchema } from "@/feature/packaging/schema/packagingCostUpdate.schema"
import { responsePackagingSchema } from "@/feature/packaging/schema/packaging.schema"
import type { CreatePackagingInput, UpdatePackagingInput } from "@/feature/packaging/schema/packaging.schema"

const packagingListResponseSchema = apiListResponseSchema(responsePackagingSchema)
const packagingPaginatedListResponseSchema = apiPaginatedListResponseSchema(responsePackagingSchema)
const packagingItemResponseSchema = apiItemResponseSchema(responsePackagingSchema)
const packagingMutationResponseSchema = apiMutationResponseSchema(responsePackagingSchema)

export async function getPackagingsAPI() {
    try {
        const { data } = await api.get("/packagings", { params: { classification: "specific", status: "active" } })
        return packagingListResponseSchema.parse(data)
    } catch (error) {
        handleApiError(error)
    }
}

export async function getPackagingsPaginatedAPI(params: { page: number; limit?: number; search?: string; classification?: "specific" | "generic"; packagingRole?: "unit" | "intermediate" | "pallet"; status?: "active" | "inactive" | "all" }) {
    try {
        const { data } = await api.get("/packagings", {
            params: { ...params, search: params.search || undefined },
        })
        return packagingPaginatedListResponseSchema.parse(data)
    } catch (error) {
        handleApiError(error)
    }
}

export async function getPackagingByIdAPI(id: number) {
    try {
        const { data } = await api.get(`/packagings/${id}`)
        return packagingItemResponseSchema.parse(data)
    } catch (error) {
        handleApiError(error)
    }
}

export async function createPackagingAPI(formData: CreatePackagingInput) {
    try {
        const { data } = await api.post("/packagings", formData)
        return packagingMutationResponseSchema.parse(data)
    } catch (error) {
        handleApiError(error)
    }
}

export async function updatePackagingAPI(id: number, formData: UpdatePackagingInput) {
    try {
        const { data } = await api.put(`/packagings/${id}`, formData)
        return packagingMutationResponseSchema.parse(data)
    } catch (error) {
        handleApiError(error)
    }
}

export const bulkImportPackagingsAPI = (file: File) => postBulkImportFile("/packagings/bulk-import", file)

// Actualizar costos por Excel: descargar los vigentes → vista previa → confirmar.
export const downloadPackagingCostsAPI = () => getBulkImportTemplate("/packagings/cost-update/export")

export async function previewPackagingCostUpdateAPI(file: File) {
    return apiItemResponseSchema(packagingCostUpdatePreviewSchema).parse(await postBulkImportPreviewFile("/packagings/cost-update/preview", file)).data
}

export async function confirmPackagingCostUpdateAPI(file: File, previewHash: string) {
    return apiMutationResponseSchema(packagingCostUpdateResultSchema).parse(await postBulkImportPreviewFile("/packagings/cost-update/confirm", file, previewHash))
}
export const downloadPackagingImportTemplateAPI = () => getBulkImportTemplate("/packagings/bulk-import/template")
