import { showErrorToast } from "@/shared/i18n/showErrorToast"
import { useState } from "react"
import { useForm, Controller } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useTranslation } from "react-i18next"
import { toast } from "sonner"
import type { z } from "zod"
import { createProductRawMaterialSchema } from "@/feature/product/schema/productRawMaterial.schema"
import type { ProductRawMaterialResponse } from "@/feature/product/schema/productRawMaterial.schema"
import {
    createProductRawMaterialAPI,
    deleteProductRawMaterialAPI,
    getProductRawMaterialsAPI,
    updateProductRawMaterialAPI,
} from "@/feature/product/api/productRawMaterial.api"
import { getRawMaterialsAPI } from "@/feature/rawMaterial/api/rawMaterial.api"
import { getProductVariantsAPI } from "@/feature/product/api/productVariant.api"
import { getPresentationsAPI } from "@/feature/presentation/api/presentation.api"
import { boxWeightPounds, formatPounds, poundsShare, RECIPE_TOLERANCE_PERCENT } from "@/feature/product/util/recipePounds"
import { RawMaterialSelect } from "@/feature/rawMaterial/component/rawMaterialSelect.component"
import { FormField } from "@/shared/component/formField.component"
import { Input } from "@/shared/component/input.component"
import { Button } from "@/shared/component/button.component"
import { Table, TableBody, TableContainer, TableEmpty, TableHead, TableRow, Td, Th } from "@/shared/component/table.component"
import { getFieldErrorMessage } from "@/shared/i18n/getFieldErrorMessage"
import { toOptionalNumber } from "@/shared/form/toOptionalNumber"
import { catalogDisplayName } from "@/shared/utils/catalogDisplayName"

// Receta por caja en libras, como la fórmula del sistema de Legumex (2026-12-10): el admin escribe las libras de
// cada materia prima en UNA caja y el % se calcula con el SKU (unidades por caja × peso neto). Una fila anterior
// que solo tiene % se pasa a libras al editarla.
const rawMaterialFormSchema = createProductRawMaterialSchema.omit({ productId: true })
type RawMaterialFormInput = z.infer<typeof rawMaterialFormSchema>

function toFormValues(productRawMaterial: ProductRawMaterialResponse): Partial<RawMaterialFormInput> {
    return {
        rawMaterialId: productRawMaterial.rawMaterialId,
        poundsPerBox: productRawMaterial.poundsPerBox ?? undefined,
    }
}

type ProductRawMaterialSectionProps = {
    productId: number
    // Recorrido guiado de un PCT: solo materia prima de planta.
    origin?: "plant"
}

export function ProductRawMaterialSection({ productId, origin }: Readonly<ProductRawMaterialSectionProps>) {
    const { t, i18n } = useTranslation()
    const queryClient = useQueryClient()
    const [editingId, setEditingId] = useState<number | null>(null)
    // Fuerza a que el <form> se desmonte/remonte tras guardar -- reset({}) limpia el estado de
    // react-hook-form, pero el <Input> numérico (poundsPerBox) es no
    // controlados (register/ref); remontarlo garantiza que el DOM quede realmente en blanco.
    // RawMaterialSelect no lo necesita (es un componente controlado vía Controller/value-onChange),
    // pero remontar no le hace daño.
    const [formResetKey, setFormResetKey] = useState(0)

    const productRawMaterialsQuery = useQuery({
        queryKey: ["productRawMaterials"],
        queryFn: getProductRawMaterialsAPI,
    })
    const rawMaterialsQuery = useQuery({ queryKey: ["rawMaterials"], queryFn: getRawMaterialsAPI })
    const variantsQuery = useQuery({ queryKey: ["productVariants"], queryFn: getProductVariantsAPI })
    const presentationsQuery = useQuery({ queryKey: ["presentations"], queryFn: getPresentationsAPI })

    const productRawMaterials = (productRawMaterialsQuery.data?.data ?? []).filter(
        (productRawMaterial) => productRawMaterial.productId === productId
    )
    const rawMaterialNameById = new Map((rawMaterialsQuery.data?.data ?? []).map((rawMaterial) => [rawMaterial.id, catalogDisplayName(rawMaterial, i18n.resolvedLanguage ?? i18n.language)]))

    // Un producto = un SKU: su caja (unidades por caja × peso de la presentación) es la base de la receta.
    const sku = (variantsQuery.data?.data ?? []).filter(variant => variant.productId === productId).sort((a, b) => a.id - b.id)[0]
    const presentation = (presentationsQuery.data?.data ?? []).find(row => row.id === sku?.presentationId)
    const boxPounds = sku && presentation ? boxWeightPounds(sku.bagsPerBox, presentation.netWeightGrams) : null
    // Total en vivo: el aviso no bloquea guardar una fila (la receta se arma fila por fila); cotizar sí exige que cuadre.
    const poundsTotal = productRawMaterials.reduce((sum, row) => sum + (row.poundsPerBox ?? 0), 0)
    const isComplete = boxPounds !== null && Math.abs(poundsTotal / boxPounds * 100 - 100) <= RECIPE_TOLERANCE_PERCENT
    // La primera materia prima propone el peso completo de la caja (conveniencia; se puede cambiar antes de guardar).
    const isFirstRawMaterial = !editingId && productRawMaterials.length === 0

    const {
        register,
        control,
        handleSubmit,
        reset,
        formState: { errors },
    } = useForm<RawMaterialFormInput>({ resolver: zodResolver(rawMaterialFormSchema) })

    const invalidate = () => queryClient.invalidateQueries({ queryKey: ["productRawMaterials"] })

    const createMutation = useMutation({
        mutationFn: createProductRawMaterialAPI,
        onSuccess: (data) => {
            invalidate()
            toast.success(data.message)
            reset({})
            setFormResetKey((key) => key + 1)
        },
        onError: (error) => showErrorToast(error),
    })

    const updateMutation = useMutation({
        mutationFn: ({ id, formData }: { id: number; formData: RawMaterialFormInput }) =>
            updateProductRawMaterialAPI(id, formData),
        onSuccess: (data) => {
            invalidate()
            toast.success(data.message)
            setEditingId(null)
            reset({})
            setFormResetKey((key) => key + 1)
        },
        onError: (error) => showErrorToast(error),
    })

    const deleteMutation = useMutation({
        mutationFn: deleteProductRawMaterialAPI,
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

    function startEdit(productRawMaterial: ProductRawMaterialResponse) {
        setEditingId(productRawMaterial.id)
        reset(toFormValues(productRawMaterial))
    }

    function cancelEdit() {
        setEditingId(null)
        reset({})
    }

    if (!variantsQuery.isLoading && !sku) return <p role="status" className="rounded-lg border border-warning-border bg-warning-bg p-3 text-sm text-ink-900">
        {t("productRawMaterial.form.presentationFirst")}
    </p>

    return (
        <div>
            {sku && <p className="mb-4 text-sm text-ink-600">
                {t("productRawMaterial.form.boxBasis", { sku: sku.skuCode, units: sku.bagsPerBox, presentation: presentation?.displayLabel ?? "", pounds: boxPounds === null ? "—" : formatPounds(boxPounds) })}
            </p>}
            <TableContainer className="mb-4">
                <Table>
                    <TableHead>
                        <TableRow>
                            <Th>{t("productRawMaterial.form.rawMaterialId")}</Th>
                            <Th>{t("productRawMaterial.form.poundsPerBox")}</Th>
                            <Th>{t("productRawMaterial.form.percentage")}</Th>
                            <Th>{t("common.actions")}</Th>
                        </TableRow>
                    </TableHead>
                    <TableBody>
                        {productRawMaterials.map((productRawMaterial) => (
                            <TableRow key={productRawMaterial.id}>
                                <Td>{rawMaterialNameById.get(productRawMaterial.rawMaterialId) ?? "-"}</Td>
                                <Td className="tabular-nums">{productRawMaterial.poundsPerBox != null ? `${formatPounds(productRawMaterial.poundsPerBox)} lb` : t("productRawMaterial.form.legacyPercentage", { percentage: productRawMaterial.percentage ?? 0 })}</Td>
                                <Td className="tabular-nums">{productRawMaterial.poundsPerBox != null && boxPounds ? `${poundsShare(productRawMaterial.poundsPerBox, boxPounds)} %` : "-"}</Td>
                                <Td className="space-x-3">
                                    <button
                                        type="button"
                                        onClick={() => startEdit(productRawMaterial)}
                                        className="inline-flex min-h-control items-center rounded-action px-2 font-medium text-focus underline decoration-brand-300 underline-offset-4 transition-colors hover:bg-brand-300/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
                                    >
                                        {t("common.edit")}
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => deleteMutation.mutate(productRawMaterial.id)}
                                        className="inline-flex min-h-control items-center rounded-action px-2 font-medium text-danger underline underline-offset-4 transition-colors hover:bg-danger-bg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
                                    >
                                        {t("common.delete")}
                                    </button>
                                </Td>
                            </TableRow>
                        ))}
                        {productRawMaterials.length === 0 && (
                            <TableEmpty message={t("productRawMaterial.table.empty")} colSpan={4} />
                        )}
                    </TableBody>
                </Table>
            </TableContainer>

            {productRawMaterials.length > 0 && (
                <p className={`mb-4 text-sm font-semibold ${isComplete ? "text-ink-900" : "text-danger"}`}>
                    {t("productRawMaterial.form.poundsTotal", { total: formatPounds(poundsTotal), box: boxPounds === null ? "—" : formatPounds(boxPounds) })}
                    {!isComplete && ` — ${t("productRawMaterial.form.poundsTotalIncomplete")}`}
                </p>
            )}

            <form key={formResetKey} onSubmit={onSubmit} className="grid grid-cols-1 gap-x-4 sm:grid-cols-2">
                <FormField
                    label={t("productRawMaterial.form.rawMaterialId")}
                    htmlFor="rawMaterialId"
                    error={getFieldErrorMessage(t, errors.rawMaterialId)}
                    required
                >
                    <Controller
                        name="rawMaterialId"
                        control={control}
                        render={({ field }) => (
                            <RawMaterialSelect
                                inputId="rawMaterialId"
                                origin={origin}
                                hasError={!!errors.rawMaterialId}
                                value={field.value}
                                onChange={field.onChange}
                            />
                        )}
                    />
                </FormField>

                <FormField
                    label={t("productRawMaterial.form.poundsPerBoxInput")}
                    htmlFor="poundsPerBox"
                    error={getFieldErrorMessage(t, errors.poundsPerBox)}
                    required
                >
                    <Input
                        id="poundsPerBox"
                        type="number"
                        step="any"
                        min={0}
                        defaultValue={isFirstRawMaterial && boxPounds !== null ? formatPounds(boxPounds) : undefined}
                        hasError={!!errors.poundsPerBox}
                        {...register("poundsPerBox", { setValueAs: toOptionalNumber })}
                    />
                </FormField>

                <div className="flex gap-3 sm:col-span-2">
                    <Button type="submit" disabled={createMutation.isPending || updateMutation.isPending}>
                        {editingId ? t("common.save") : t("productRawMaterial.form.addButton")}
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
