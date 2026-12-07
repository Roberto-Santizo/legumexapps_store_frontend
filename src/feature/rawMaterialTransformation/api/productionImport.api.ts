import { getBulkImportTemplate, postBulkImportPreviewFile } from "@/shared/api/bulkImport.api"
import { apiItemResponseSchema, apiMutationResponseSchema } from "@/shared/schema/apiResponse.schema"
import { productionImportPreviewSchema, productionImportSummarySchema } from "@/feature/rawMaterialTransformation/schema/productionImport.schema"

const BASE = "/production-import"

export const downloadProductionImportTemplateAPI = () => getBulkImportTemplate(`${BASE}/template`)

export async function previewProductionImportAPI(file: File) {
    return apiItemResponseSchema(productionImportPreviewSchema).parse(await postBulkImportPreviewFile(`${BASE}/preview`, file)).data
}

export async function confirmProductionImportAPI(file: File, previewHash: string) {
    return apiMutationResponseSchema(productionImportSummarySchema).parse(await postBulkImportPreviewFile(`${BASE}/confirm`, file, previewHash))
}
