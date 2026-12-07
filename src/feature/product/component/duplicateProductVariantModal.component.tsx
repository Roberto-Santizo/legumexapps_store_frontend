import { useRef } from "react"
import { Controller, useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useTranslation } from "react-i18next"
import { toast } from "sonner"
import { getFixedProductDetailsAPI } from "../api/product.api"
import { duplicateProductVariantAPI } from "../api/productVariant.api"
import { duplicateProductVariantSchema } from "../schema/productDuplication.schema"
import type { DuplicateProductVariantInput } from "../schema/productDuplication.schema"
import type { ProductVariantResponse } from "../schema/productVariant.schema"
import { PresentationSelect } from "@/feature/presentation/component/presentationSelect.component"
import { Modal } from "@/shared/component/modal.component"
import { Input } from "@/shared/component/input.component"
import { FormField } from "@/shared/component/formField.component"
import { Button } from "@/shared/component/button.component"
import { getFieldErrorMessage } from "@/shared/i18n/getFieldErrorMessage"
import { showErrorToast } from "@/shared/i18n/showErrorToast"

export function DuplicateProductVariantModal({ variant, onClose }: Readonly<{ variant: ProductVariantResponse; onClose: () => void }>) {
    const { t } = useTranslation()
    const queryClient = useQueryClient()
    const skuRef = useRef<HTMLInputElement>(null)
    const form = useForm<DuplicateProductVariantInput>({ resolver: zodResolver(duplicateProductVariantSchema), defaultValues: { skuCode: "" } })
    const mutation = useMutation({ mutationFn: (values: DuplicateProductVariantInput) => duplicateProductVariantAPI(variant.id, values), onSuccess: result => {
        queryClient.invalidateQueries({ queryKey: ["products"] })
        queryClient.invalidateQueries({ queryKey: ["productVariants"] })
        toast.success(result.message)
        onClose()
    }, onError: showErrorToast })
    const { errors } = form.formState
    // Details include inactive SKUs: their presentations remain reserved by the backend rule.
    const details = useQuery({ queryKey: ["fixedProductDetails", variant.productId], queryFn: () => getFixedProductDetailsAPI(variant.productId), retry: false, refetchOnMount: "always" })
    const occupied = [...new Set([variant.presentationId, ...(details.data?.data.productVariants ?? []).map(row => row.sizePresentation?.id)].filter((id): id is number => typeof id === "number"))]
    const selection = form.watch()
    const ready = !!details.data && !details.isFetching && !details.isError
    const canSubmit = ready && duplicateProductVariantSchema.safeParse(selection).success && !occupied.includes(selection.presentationId)
    const sku = form.register("skuCode")
    return <Modal title={t("duplication.variantTitle")} scrollBody initialFocusRef={skuRef} onClose={() => { if (!mutation.isPending) onClose() }}>
        <form noValidate className="space-y-4" onSubmit={event => { event.stopPropagation(); void form.handleSubmit(values => {
            if (!ready || occupied.includes(values.presentationId)) { form.setError("presentationId", { type: "manual", message: t("duplication.otherPresentation") }); return }
            mutation.mutate(values)
        })(event) }}>
            <p className="break-words text-sm text-ink-600">{t("duplication.copying", { name: variant.skuCode })}</p>
            <fieldset disabled={mutation.isPending} className="min-w-0 space-y-4">
                <FormField htmlFor="duplicate-variant-sku" label={t("duplication.newSku")} required error={getFieldErrorMessage(t, errors.skuCode)}>
                    <Input id="duplicate-variant-sku" maxLength={60} hasError={!!errors.skuCode} {...sku} ref={element => { sku.ref(element); skuRef.current = element }} />
                </FormField>
                <Controller control={form.control} name="presentationId" render={({ field }) => <FormField htmlFor="duplicate-variant-presentation" label={t("productVariant.form.presentationId")} required error={errors.presentationId?.type === "manual" ? errors.presentationId.message : getFieldErrorMessage(t, errors.presentationId)}>
                    <PresentationSelect inputId="duplicate-variant-presentation" value={field.value} onChange={field.onChange} hasError={!!errors.presentationId} disabled={mutation.isPending || !ready} disabledPresentationIds={occupied} />
                </FormField>} />
            </fieldset>
            {details.isFetching && <p role="status" className="text-sm text-ink-600">{t("common.loading")}</p>}
            {details.isError && <p role="alert" className="text-sm text-danger">{t("common.loadError")}</p>}
            <p className="text-sm text-ink-600">{t("duplication.otherPresentation")}</p>
            <p role="status" className="rounded-control border border-warning-border bg-warning-bg p-3 text-sm text-ink-900">{t("duplication.reviewMaterials")}</p>
            {mutation.isError && <p role="alert" className="break-words text-sm text-danger">{mutation.error.message}</p>}
            <div className="flex flex-wrap justify-end gap-3"><Button variant="secondary" disabled={mutation.isPending} onClick={onClose}>{t("common.cancel")}</Button><Button type="submit" disabled={mutation.isPending || !canSubmit}>{t(mutation.isPending ? "common.loading" : "duplication.save")}</Button></div>
        </form>
    </Modal>
}
