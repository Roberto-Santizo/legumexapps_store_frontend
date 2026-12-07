import { catalogDisplayName } from "@/shared/utils/catalogDisplayName"
import { useState } from "react"
import { useQuery } from "@tanstack/react-query"
import { useTranslation } from "react-i18next"
import { getCategoriesAPI } from "@/feature/category/api/category.api"
import { getSubCategoriesAPI } from "@/feature/category/api/subCategory.api"
import { CatalogCreatableSelect } from "@/shared/component/catalogCreatableSelect.component"
import { CreateCategoryModal } from "@/feature/category/component/createCategoryModal.component"
import { CreateSubCategoryModal } from "@/feature/category/component/createSubCategoryModal.component"
import type { CategoryResponse } from "@/feature/category/schema/category.schema"
import type { SubCategoryResponse } from "@/feature/category/schema/subCategory.schema"
import { FormField } from "@/shared/component/formField.component"

type ProductCategorySelectProps = {
    inputId: string
    value?: number
    onChange: (id?: number) => void
    error?: string
}

export function ProductCategorySelect({ inputId, value, onChange, error }: Readonly<ProductCategorySelectProps>) {
    const { t, i18n } = useTranslation()
    const language = i18n.resolvedLanguage ?? i18n.language
    // undefined infiere la categoría al editar; null representa una selección borrada.
    const [categoryId, setCategoryId] = useState<number | null>()
    const [createdCategory, setCreatedCategory] = useState<CategoryResponse | null>(null)
    const [createdSubCategory, setCreatedSubCategory] = useState<SubCategoryResponse | null>(null)
    const categories = useQuery({ queryKey: ["categories"], queryFn: getCategoriesAPI })
    const subCategories = useQuery({ queryKey: ["subCategories"], queryFn: getSubCategoriesAPI })
    const categoryRows = categories.data?.data ?? []
    const subCategoryRows = subCategories.data?.data ?? []
    const categoryOptions = (createdCategory && !categoryRows.some(row => row.id === createdCategory.id) ? [...categoryRows, createdCategory] : categoryRows)
        .filter(row => row.isActive)
        .map(row => ({ value: row.id, label: catalogDisplayName(row, language) }))
    const selectedCategory = categoryId === undefined
        ? subCategories.data?.data.find(row => row.id === value)?.categoryId
        : categoryId
    const subOptions = (createdSubCategory && !subCategoryRows.some(row => row.id === createdSubCategory.id) ? [...subCategoryRows, createdSubCategory] : subCategoryRows)
        .filter(row => row.isActive && row.categoryId === selectedCategory
            && categoryOptions.some(category => category.value === row.categoryId))
        .map(row => ({ value: row.id, label: catalogDisplayName(row, language) }))

    return <div>
        <FormField htmlFor={`${inputId}-category`} label={t("subCategory.form.categoryId")} required>
            <CatalogCreatableSelect
                inputId={`${inputId}-category`}
                options={categoryOptions}
                value={selectedCategory ?? undefined}
                onChange={id => { setCategoryId(id ?? null); onChange(undefined) }}
                renderCreateModal={props => <CreateCategoryModal {...props} onCreated={created => { setCreatedCategory(created); props.onCreated(created) }} />}
                isDisabled={categories.isLoading || categories.isError}
                isLoading={categories.isLoading}
                placeholder={t("product.form.chooseCategory")}
            />
        </FormField>
        <FormField htmlFor={inputId} label={t("product.form.subCategoryId")} required error={error}>
            <CatalogCreatableSelect
                inputId={inputId}
                options={subOptions}
                value={value}
                onChange={onChange}
                renderCreateModal={props => <CreateSubCategoryModal {...props} categoryId={selectedCategory!} onCreated={created => { setCreatedSubCategory(created); props.onCreated(created) }} />}
                isDisabled={!selectedCategory || subCategories.isLoading || subCategories.isError || categories.isError}
                isLoading={subCategories.isLoading}
                hasError={Boolean(error)}
                placeholder={t(selectedCategory ? "common.searchPlaceholder" : "product.form.chooseCategoryFirst")}
            />
        </FormField>
        {(categories.isError || subCategories.isError)
            && <p role="alert" className="text-danger">{t("common.loadError")}</p>}
    </div>
}
