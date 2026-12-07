import { apiMessageResponseSchema } from "@/shared/schema/apiResponse.schema"
import type { DuplicateProductInput } from "../schema/productDuplication.schema"
import api from "@/shared/api/api"
import { handleApiError } from "@/shared/api/handleApiError"
import { apiItemResponseSchema, apiMutationResponseSchema, apiPaginatedListResponseSchema } from "@/shared/schema/apiResponse.schema"
import { getBulkImportTemplate } from "@/shared/api/bulkImport.api"
import { productListItemSchema, responseProductSchema } from "@/feature/product/schema/product.schema"
import type { CreateProductInput, UpdateProductInput } from "@/feature/product/schema/product.schema"
import { productDetailsSchema } from "@/feature/product/schema/productDetails.schema"
import { productSetupSchema } from "@/feature/product/schema/productSetup.schema"

const detailsResponseSchema = apiItemResponseSchema(productDetailsSchema)

export async function getFixedProductDetailsAPI(id: number) {
    try {
        const { data } = await api.get(`/products/${id}/details`)
        return detailsResponseSchema.parse(data)
    } catch (error) { handleApiError(error) }
}

const productPaginatedListResponseSchema = apiPaginatedListResponseSchema(productListItemSchema)
const productItemResponseSchema = apiItemResponseSchema(responseProductSchema)
const productMutationResponseSchema = apiMutationResponseSchema(responseProductSchema)

export async function getProductsPaginatedAPI(params: { page: number; limit?: number; search?: string }) {
    try {
        const { data } = await api.get("/products", {
            params: { page: params.page, limit: params.limit, search: params.search || undefined },
        })
        return productPaginatedListResponseSchema.parse(data)
    } catch (error) {
        handleApiError(error)
    }
}

export async function getProductByIdAPI(id: number) {
    try {
        const { data } = await api.get(`/products/${id}`)
        return productItemResponseSchema.parse(data)
    } catch (error) {
        handleApiError(error)
    }
}

export async function createProductAPI(formData: CreateProductInput) {
    try {
        const { data } = await api.post("/products", formData)
        return productMutationResponseSchema.parse(data)
    } catch (error) {
        handleApiError(error)
    }
}

export async function updateProductAPI(id: number, formData: UpdateProductInput) {
    try {
        const { data } = await api.put(`/products/${id}`, formData)
        return productMutationResponseSchema.parse(data)
    } catch (error) {
        handleApiError(error)
    }
}

export async function updateProductStatusAPI(id: number, isActive: boolean) {
    try {
        const { data } = await api.patch(`/products/${id}/status`, { isActive })
        return productMutationResponseSchema.parse(data)
    } catch (error) {
        handleApiError(error)
    }
}

export const downloadProductImportTemplateAPI = () => getBulkImportTemplate("/products/bulk-import/template")

export async function duplicateProductAPI(id: number, input: DuplicateProductInput) {
    try {
        const { data } = await api.post(`/products/${id}/duplicate`, input)
        return productMutationResponseSchema.parse(data)
    } catch (error) { handleApiError(error) }
}

export async function permanentlyDeleteProductAPI(id: number) {
    try { return apiMessageResponseSchema.parse((await api.delete(`/products/${id}/permanent`)).data) }
    catch (error) { handleApiError(error) }
}

// Recorrido guiado: avance por pasos y finalizar (el producto sale del borrador y entra a los cotizadores).
const setupResponseSchema = apiItemResponseSchema(productSetupSchema)
const setupMutationSchema = apiMutationResponseSchema(productSetupSchema)

export async function getProductSetupAPI(id: number) {
    try {
        const { data } = await api.get(`/products/${id}/setup`)
        return setupResponseSchema.parse(data).data
    } catch (error) {
        handleApiError(error)
    }
}

export async function completeProductSetupAPI(id: number) {
    try {
        const { data } = await api.post(`/products/${id}/setup/complete`)
        return setupMutationSchema.parse(data)
    } catch (error) {
        handleApiError(error)
    }
}
