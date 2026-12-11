import { useRef } from "react"
import { useTranslation } from "react-i18next"
import { useNavigate } from "react-router-dom"
import { Controller, useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import { duplicateProductAPI, getProductByIdAPI } from "../api/product.api"
import { getProductVariantsAPI } from "../api/productVariant.api"
import { duplicateProductFormSchema } from "../schema/productDuplication.schema"
import type { DuplicateProductFormValues } from "../schema/productDuplication.schema"
import type { ProductResponse } from "../schema/product.schema"
import type { ProductVariantResponse } from "../schema/productVariant.schema"
import { ProductCategorySelect } from "./productCategorySelect.component"
import { ClientSelect } from "@/feature/client/component/clientSelect.component"
import { Modal } from "@/shared/component/modal.component"
import { FormField } from "@/shared/component/formField.component"
import { Input } from "@/shared/component/input.component"
import { Checkbox } from "@/shared/component/checkbox.component"
import { Button } from "@/shared/component/button.component"
import { getFieldErrorMessage } from "@/shared/i18n/getFieldErrorMessage"
import { showErrorToast } from "@/shared/i18n/showErrorToast"
import { copyName } from "@/shared/utils/copyName"

function DuplicateProductForm({ product, variants, onClose }: Readonly<{ product: ProductResponse; variants: ProductVariantResponse[]; onClose: () => void }>) {
    const { t } = useTranslation()
    const navigate = useNavigate()
    const queryClient = useQueryClient()
    const nameRef = useRef<HTMLInputElement>(null)
    const form = useForm<DuplicateProductFormValues>({ resolver: zodResolver(duplicateProductFormSchema), defaultValues: {
        displayName: copyName(product.displayName, t("duplication.suffix"), 120), clientId: product.clientId, subCategoryId: product.subCategoryId,
        variants: variants.map(row => ({ fromVariantId: row.id, selected: false, skuCode: "" })),
    } })
    const { errors } = form.formState
    const mutation = useMutation({ mutationFn: (values: DuplicateProductFormValues) => duplicateProductAPI(product.id, {
        displayName: values.displayName, clientId: values.clientId, subCategoryId: values.subCategoryId,
        variants: values.variants.filter(row => row.selected).map(({ fromVariantId, skuCode }) => ({ fromVariantId, skuCode: skuCode.trim() })),
    }), onSuccess: result => {
        queryClient.invalidateQueries({ queryKey: ["products"] })
        queryClient.invalidateQueries({ queryKey: ["productVariants"] })
        toast.success(result.message)
        onClose()
        navigate(`/admin/products/${result.data.id}/edit`)
    }, onError: showErrorToast })
    const selected = form.watch("variants")
    const name = form.register("displayName")
    return <Modal title={t("duplication.productTitle")} onClose={() => { if (!mutation.isPending) onClose() }} scrollBody initialFocusRef={nameRef}>
        <form noValidate className="min-w-0 space-y-4" onSubmit={event => { event.stopPropagation(); void form.handleSubmit(values => mutation.mutate(values))(event) }}>
            <fieldset disabled={mutation.isPending} className="min-w-0 space-y-4">
                <FormField htmlFor="copy-product-name" label={t("duplication.newName")} required error={getFieldErrorMessage(t, errors.displayName)}>
                    <Input id="copy-product-name" maxLength={120} {...name} ref={element => { name.ref(element); nameRef.current = element }} hasError={!!errors.displayName} />
                </FormField>
                <Controller control={form.control} name="clientId" render={({ field }) => <FormField htmlFor="copy-client" label={t("product.form.clientId")} required error={getFieldErrorMessage(t, errors.clientId)}><ClientSelect inputId="copy-client" value={field.value} onChange={field.onChange} hasError={!!errors.clientId} /></FormField>} />
                <Controller control={form.control} name="subCategoryId" render={({ field }) => <ProductCategorySelect inputId="copy-subcategory" value={field.value} onChange={field.onChange} error={getFieldErrorMessage(t, errors.subCategoryId)} />} />
                <p className="text-sm text-ink-600">{t("duplication.imageHelp")}</p>
                <p className="text-sm text-ink-900">{t("duplication.selectSkus")}</p>
                <ul className="space-y-3">{variants.map((variant, index) => <li key={variant.id} className="min-w-0 rounded-control border border-line p-3">
                    <Checkbox label={t("duplication.copySku", { sku: variant.skuCode })} {...form.register(`variants.${index}.selected`)} />
                    <FormField htmlFor={`copy-sku-${variant.id}`} label={t("duplication.newSku")} required={selected[index]?.selected} error={errors.variants?.[index]?.skuCode?.message === "duplication.repeatedSku" ? t("duplication.repeatedSku") : getFieldErrorMessage(t, errors.variants?.[index]?.skuCode)}>
                        <Input id={`copy-sku-${variant.id}`} maxLength={60} disabled={!selected[index]?.selected} hasError={!!errors.variants?.[index]?.skuCode} {...form.register(`variants.${index}.skuCode`)} />
                    </FormField>
                </li>)}</ul>
                {errors.variants?.root?.message === "duplication.singleSku" || errors.variants?.message === "duplication.singleSku" ? <p role="alert" className="mt-2 text-sm text-danger">{t("duplication.singleSku")}</p> : null}
            </fieldset>
            {mutation.isError && <p role="alert" className="break-words text-sm text-danger">{mutation.error.message}</p>}
            <div className="flex flex-wrap justify-end gap-3"><Button variant="secondary" disabled={mutation.isPending} onClick={onClose}>{t("common.cancel")}</Button><Button type="submit" disabled={mutation.isPending}>{t(mutation.isPending ? "common.loading" : "duplication.save")}</Button></div>
        </form>
    </Modal>
}

export function DuplicateProductModal({ productId, onClose }: Readonly<{ productId: number; onClose: () => void }>) {
    const { t } = useTranslation()
    const product = useQuery({ queryKey: ["products", productId], queryFn: () => getProductByIdAPI(productId), retry: false })
    const variants = useQuery({ queryKey: ["productVariants"], queryFn: getProductVariantsAPI, retry: false })
    if (product.data && variants.data) return <DuplicateProductForm product={product.data.data} variants={variants.data.data.filter(row => row.productId === productId && row.isActive)} onClose={onClose} />
    return <Modal title={t("duplication.productTitle")} onClose={onClose} scrollBody><p role={product.isError || variants.isError ? "alert" : "status"}>{t(product.isError || variants.isError ? "common.loadError" : "common.loading")}</p></Modal>
}
