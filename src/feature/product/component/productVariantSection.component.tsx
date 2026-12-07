import { MissingFieldsNotice } from "@/shared/component/missingFieldsNotice.component"
import { showErrorToast } from "@/shared/i18n/showErrorToast"
import { useState } from "react"
import { useForm, Controller } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useTranslation } from "react-i18next"
import { toast } from "sonner"
import { z } from "zod"
import { createProductVariantSchema } from "@/feature/product/schema/productVariant.schema"
import { DELIVERY_TERMS } from "../constant/deliveryTerm.constant"
import { FULFILLMENT_ROUTES } from "@/feature/product/constant/fulfillmentRoute.constant"
import type { FulfillmentRoute } from "@/feature/product/constant/fulfillmentRoute.constant"
import type { ProductVariantResponse } from "@/feature/product/schema/productVariant.schema"
import {
    createProductVariantAPI,
    deleteProductVariantAPI,
    getProductVariantsAPI,
    updateProductVariantAPI,
} from "@/feature/product/api/productVariant.api"
import { getPresentationsAPI } from "@/feature/presentation/api/presentation.api"
import { PresentationSelect } from "@/feature/presentation/component/presentationSelect.component"
import { FormField } from "@/shared/component/formField.component"
import { Input } from "@/shared/component/input.component"
import { Checkbox } from "@/shared/component/checkbox.component"
import { Select } from "@/shared/component/select.component"
import { Button } from "@/shared/component/button.component"
import { Table, TableBody, TableContainer, TableEmpty, TableHead, TableRow, Td, Th } from "@/shared/component/table.component"
import { getFieldErrorMessage } from "@/shared/i18n/getFieldErrorMessage"
import { toOptionalNumber } from "@/shared/form/toOptionalNumber"

import { DuplicateProductVariantModal } from "./duplicateProductVariantModal.component"
import { usePermission } from "@/shared/auth/usePermission"

const variantFormSchema = createProductVariantSchema.omit({ productId: true })
type VariantFormInput = z.infer<typeof variantFormSchema>
const EMPTY_VARIANT: Partial<VariantFormInput> = { usesPalletKit: true, defaultFulfillmentRoute: "direct", defaultDeliveryTerm: "exw" }

// Partial: una variante antigua puede no tener boxesPerPallet/bagsPerBox; se precarga vacía para
// poder editarla, pero el schema exige completarlos antes de guardar.
function toFormValues(variant: ProductVariantResponse): Partial<VariantFormInput> {
    return {
        skuCode: variant.skuCode,
        presentationId: variant.presentationId ?? undefined,
        boxesPerPallet: variant.boxesPerPallet ?? undefined,
        bagsPerBox: variant.bagsPerBox ?? undefined,
        unitsPerIntermediatePackage: variant.unitsPerIntermediatePackage ?? undefined,
        usesPalletKit: variant.usesPalletKit,
        defaultFulfillmentRoute: variant.defaultFulfillmentRoute,
        defaultDeliveryTerm: variant.defaultDeliveryTerm,
    }
}

// defaultFulfillmentRoute: la forma de surtido elegida al inicio del recorrido (products.supplyRoute). Con ella el
// campo y la columna se ocultan: todos los SKU la usan y el backend la impone. Sin ella (productos anteriores) se
// sigue eligiendo por SKU.
export function ProductVariantSection({ productId, defaultFulfillmentRoute }: Readonly<{ productId: number; defaultFulfillmentRoute?: FulfillmentRoute }>) {
    const { t } = useTranslation()
    const { hasPermission } = usePermission()
    const [duplicateVariant, setDuplicateVariant] = useState<ProductVariantResponse | null>(null)
    const queryClient = useQueryClient()
    const [editingId, setEditingId] = useState<number | null>(null)
    const [formResetKey, setFormResetKey] = useState(0)
    const routeFromProduct = defaultFulfillmentRoute !== undefined
    const emptyVariant: Partial<VariantFormInput> = { ...EMPTY_VARIANT, defaultFulfillmentRoute: defaultFulfillmentRoute ?? EMPTY_VARIANT.defaultFulfillmentRoute }

    const variantsQuery = useQuery({ queryKey: ["productVariants"], queryFn: getProductVariantsAPI })
    const presentationsQuery = useQuery({ queryKey: ["presentations"], queryFn: getPresentationsAPI })

    const variants = (variantsQuery.data?.data ?? []).filter((variant) => variant.productId === productId)
    const presentationNameById = new Map((presentationsQuery.data?.data ?? []).map((p) => [p.id, p.displayLabel]))

    const {
        register,
        control,
        handleSubmit,
        reset,
        formState,
    } = useForm<VariantFormInput>({ resolver: zodResolver(variantFormSchema), defaultValues: emptyVariant })

    const { errors } = formState
    const invalidate = () => Promise.all([
        queryClient.invalidateQueries({ queryKey: ["productVariants"] }),
        queryClient.invalidateQueries({ queryKey: ["products"] }),
    ])

    const createMutation = useMutation({
        mutationFn: createProductVariantAPI,
        onSuccess: (data) => {
            invalidate()
            toast.success(data.message)
            reset(emptyVariant)
            setFormResetKey((key) => key + 1)
        },
        onError: (error) => showErrorToast(error),
    })

    const updateMutation = useMutation({
        mutationFn: ({ id, formData }: { id: number; formData: VariantFormInput }) =>
            updateProductVariantAPI(id, formData),
        onSuccess: (data) => {
            invalidate()
            toast.success(data.message)
            setEditingId(null)
            reset(emptyVariant)
            setFormResetKey((key) => key + 1)
        },
        onError: (error) => showErrorToast(error),
    })

    const deleteMutation = useMutation({
        mutationFn: deleteProductVariantAPI,
        onSuccess: (data) => {
            invalidate()
            toast.success(data.message)
        },
        onError: (error) => showErrorToast(error),
    })

    const onSubmit = handleSubmit((formData) => {
        if (editingId) {
            updateMutation.mutate({ id: editingId, formData })
        } else {
            createMutation.mutate({ ...formData, productId })
        }
    })

    function startEdit(variant: ProductVariantResponse) {
        setEditingId(variant.id)
        reset(toFormValues(variant))
    }

    function cancelEdit() {
        setEditingId(null)
        reset(emptyVariant)
    }

    return (
        <div>
            {duplicateVariant && hasPermission("products:edit") && <DuplicateProductVariantModal variant={duplicateVariant} onClose={() => setDuplicateVariant(null)} />}
            <TableContainer className="mb-4">
                <Table>
                    <TableHead>
                        <TableRow>
                            <Th>{t("productVariant.form.skuCode")}</Th>
                            <Th>{t("productVariant.form.presentationId")}</Th>
                            <Th>{t("productVariant.form.boxesPerPallet")}</Th>
                            <Th>{t("productVariant.form.bagsPerBox")}</Th>
                            <Th>{t("productVariant.form.unitsPerIntermediatePackage")}</Th>
                            <Th>{t("productVariant.form.usesPalletKit")}</Th>
                            {!routeFromProduct && <Th>{t("productVariant.form.fulfillmentRoute")}</Th>}
                            <Th>{t("productVariant.form.defaultDeliveryTerm")}</Th>
                            <Th>{t("common.actions")}</Th>
                        </TableRow>
                    </TableHead>
                    <TableBody>
                        {variants.map((variant) => (
                            <TableRow key={variant.id}>
                                <Td>{variant.skuCode}</Td>
                                <Td>{variant.presentationId ? presentationNameById.get(variant.presentationId) ?? "-" : "-"}</Td>
                                <Td>{variant.boxesPerPallet ?? "-"}</Td>
                                <Td>{variant.bagsPerBox ?? "-"}</Td>
                                <Td>{variant.unitsPerIntermediatePackage ?? "-"}</Td>
                                <Td>{t(variant.usesPalletKit ? "common.yes" : "common.no")}</Td>
                                {!routeFromProduct && <Td>{t(`productVariant.form.fulfillmentRouteShort.${variant.defaultFulfillmentRoute}`)}</Td>}
                                <Td>{t(`quote.deliveryTerm.options.${variant.defaultDeliveryTerm}`)}</Td>
                                <Td className="space-x-3">
                                    {hasPermission("products:edit") && <Button variant="secondary" onClick={() => setDuplicateVariant(variant)}>{t("duplication.action")}</Button>}
                                    <button
                                        type="button"
                                        onClick={() => startEdit(variant)}
                                        className="inline-flex min-h-control items-center rounded-action px-2 font-medium text-focus underline decoration-brand-300 underline-offset-4 transition-colors hover:bg-brand-300/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
                                    >
                                        {t("common.edit")}
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => deleteMutation.mutate(variant.id)}
                                        className="inline-flex min-h-control items-center rounded-action px-2 font-medium text-danger underline underline-offset-4 transition-colors hover:bg-danger-bg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
                                    >
                                        {t("common.delete")}
                                    </button>
                                </Td>
                            </TableRow>
                        ))}
                        {variants.length === 0 && <TableEmpty message={t("productVariant.table.empty")} colSpan={6} />}
                    </TableBody>
                </Table>
            </TableContainer>

            <form key={formResetKey} onSubmit={onSubmit} noValidate className="grid grid-cols-1 gap-x-4 sm:grid-cols-2">
                <FormField
                    label={t("productVariant.form.skuCode")}
                    htmlFor="skuCode"
                    error={getFieldErrorMessage(t, errors.skuCode)}
                    required
                >
                    <Input id="skuCode" hasError={!!errors.skuCode} {...register("skuCode")} />
                    <p className="mt-1.5 text-sm text-ink-600">{t("productVariant.form.skuCodeHint")}</p>
                </FormField>

                <FormField
                    label={t("productVariant.form.presentationId")}
                    htmlFor="presentationId"
                    error={getFieldErrorMessage(t, errors.presentationId)}
                    required
                >
                    <Controller
                        name="presentationId"
                        control={control}
                        render={({ field }) => (
                            <PresentationSelect
                                inputId="presentationId"
                                hasError={!!errors.presentationId}
                                value={field.value}
                                onChange={field.onChange}
                                disabled={!!editingId}
                            />
                        )}
                    />
                    {editingId && (
                        <p className="mt-1.5 text-sm text-ink-600">{t("productVariant.form.presentationImmutableHint")}</p>
                    )}
                </FormField>

                <FormField
                    label={t("productVariant.form.boxesPerPallet")}
                    htmlFor="boxesPerPallet"
                    error={getFieldErrorMessage(t, errors.boxesPerPallet)}
                    required
                >
                    <Input
                        id="boxesPerPallet"
                        type="number"
                        hasError={!!errors.boxesPerPallet}
                        {...register("boxesPerPallet", { setValueAs: toOptionalNumber })}
                    />
                </FormField>

                <FormField
                    label={t("productVariant.form.bagsPerBox")}
                    htmlFor="bagsPerBox"
                    error={getFieldErrorMessage(t, errors.bagsPerBox)}
                    required
                >
                    <Input
                        id="bagsPerBox"
                        type="number"
                        hasError={!!errors.bagsPerBox}
                        {...register("bagsPerBox", { setValueAs: toOptionalNumber })}
                    />
                </FormField>
                <p className="mb-5 -mt-3 text-sm text-ink-600 sm:col-span-2">
                    {t("productVariant.form.bagsPerBoxHint")}
                </p>

                <FormField
                    label={t("productVariant.form.unitsPerIntermediatePackage")}
                    htmlFor="unitsPerIntermediatePackage"
                    error={getFieldErrorMessage(t, errors.unitsPerIntermediatePackage)}
                >
                    <Input
                        id="unitsPerIntermediatePackage"
                        type="number"
                        hasError={!!errors.unitsPerIntermediatePackage}
                        {...register("unitsPerIntermediatePackage", { setValueAs: toOptionalNumber })}
                    />
                </FormField>
                <p className="mb-5 -mt-3 text-sm text-ink-600 sm:col-span-2">
                    {t("productVariant.form.unitsPerIntermediatePackageHint")}
                </p>

                <div className="mb-5 sm:col-span-2">
                    <Checkbox id="usesPalletKit" label={t("productVariant.form.usesPalletKit")} className="-mx-3" {...register("usesPalletKit")} />
                    <p className="text-sm text-ink-600">{t("productVariant.form.usesPalletKitHint")}</p>
                </div>

                {!routeFromProduct && <><div className="sm:col-span-2">
                    <FormField label={t("productVariant.form.fulfillmentRoute")} htmlFor="defaultFulfillmentRoute" error={getFieldErrorMessage(t, errors.defaultFulfillmentRoute)} required>
                        <Select id="defaultFulfillmentRoute" hasError={!!errors.defaultFulfillmentRoute} {...register("defaultFulfillmentRoute")}>
                            {FULFILLMENT_ROUTES.map(route => <option key={route} value={route}>{t(`productVariant.form.fulfillmentRouteOptions.${route}`)}</option>)}
                        </Select>
                    </FormField>
                </div>
                <p className="mb-5 -mt-3 text-sm text-ink-600 sm:col-span-2">{t("productVariant.form.fulfillmentRouteHint")}</p></>}

                <div className="sm:col-span-2">
                    <FormField label={t("productVariant.form.defaultDeliveryTerm")} htmlFor="defaultDeliveryTerm" required error={getFieldErrorMessage(t, errors.defaultDeliveryTerm)}>
                        <Select id="defaultDeliveryTerm" {...register("defaultDeliveryTerm")}>
                            {DELIVERY_TERMS.map(term => <option key={term} value={term}>{t(`quote.deliveryTerm.options.${term}`)}</option>)}
                        </Select>
                    </FormField>
                </div>

                <div className="sm:col-span-2"><MissingFieldsNotice errors={errors} labels={Object.fromEntries(["skuCode", "presentationId", "boxesPerPallet", "bagsPerBox", "unitsPerIntermediatePackage", "usesPalletKit", "defaultFulfillmentRoute", "defaultDeliveryTerm"].map(key => [key, t(`productVariant.form.${key === "defaultFulfillmentRoute" ? "fulfillmentRoute" : key}`)]))} show={formState.isSubmitted && Object.keys(errors).length > 0} /></div>
                <div className="flex gap-3 sm:col-span-2">
                    <Button type="submit" disabled={createMutation.isPending || updateMutation.isPending}>
                        {editingId ? t("common.save") : t("productVariant.form.addButton")}
                    </Button>
                    {editingId && (
                        <Button type="button" variant="secondary" onClick={cancelEdit}>
                            {t("common.cancel")}
                        </Button>
                    )}
                </div>
            </form>
        </div>
    )
}
