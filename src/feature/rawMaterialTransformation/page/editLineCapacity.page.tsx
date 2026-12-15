import { useConfirm } from "@/shared/hook/useConfirm"
import { useUnsavedChangesWarning } from "@/shared/hook/useUnsavedChangesWarning"
import { MissingFieldsNotice } from "@/shared/component/missingFieldsNotice.component"
import { TemplateCatalogActions } from "@/feature/rawMaterialTransformation/component/templateCatalogActions.component"
import { useState } from "react"
import { Controller, useForm, useWatch } from "react-hook-form"
import type { FieldError } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom"
import { useTranslation } from "react-i18next"
import { AlertTriangle } from "lucide-react"
import { toast } from "sonner"
import { createLineCapacityAPI, getLineCapacityAPI, updateLineCapacityAPI } from "@/feature/rawMaterialTransformation/api/lineCapacity.api"
import { getOperationMaintenanceOptionsAPI } from "@/feature/rawMaterialTransformation/api/transformationConfiguration.api"
import { SKU_CODE_MAX, lineCapacityFormSchema } from "@/feature/rawMaterialTransformation/schema/transformationOperation.schema"
import type { LineCapacity, LineCapacityFormValues, LineCapacityInput } from "@/feature/rawMaterialTransformation/schema/transformationOperation.schema"
import { LINE_CAPACITIES_PATH, OPERATION_SETTINGS_PATH } from "@/feature/rawMaterialTransformation/constant/transformationOperation.constant"
import { transformationFieldError } from "@/feature/rawMaterialTransformation/util/transformationFieldError"
import { Button } from "@/shared/component/button.component"
import { Card } from "@/shared/component/card.component"
import { FormField } from "@/shared/component/formField.component"
import { Input } from "@/shared/component/input.component"
import { PageContainer } from "@/shared/component/pageContainer.component"
import { SearchableSelect } from "@/shared/component/searchableSelect.component"
import type { SearchableSelectOption } from "@/shared/component/searchableSelect.component"
import { toOptionalNumber } from "@/shared/form/toOptionalNumber"
import { showErrorToast } from "@/shared/i18n/showErrorToast"
import { buttonClassName } from "@/shared/utils/buttonClassName"
import { numberLocale } from "@/shared/format/number"

type FormProps = { capacity?: LineCapacity; isSaving: boolean; onSubmit: (values: LineCapacityInput) => void | Promise<unknown> }

// Línea y SKU identifican el rendimiento y solo se eligen al crear. Al editar se cambian las lb/h, si es la
// línea principal del SKU y si está activo; las lb/h recalculan las transformaciones que lo usan.
export function LineCapacityForm({ capacity, isSaving, onSubmit }: Readonly<FormProps>) {
    const { t, i18n } = useTranslation()
    const [params] = useSearchParams()
    const confirm = useConfirm()
    const templates = useQuery({ queryKey: ["operationOptions", "maintenance"], queryFn: getOperationMaintenanceOptionsAPI, enabled: !capacity, retry: false })
    const presetTemplate = Number(params.get("templateId")) || undefined
    const presetCapacity = Number(params.get("capacityLbPerHour")) || undefined
    const { register, handleSubmit, control, formState } = useForm<LineCapacityFormValues, unknown, LineCapacityInput>({
        resolver: zodResolver(lineCapacityFormSchema),
        defaultValues: capacity
            ? { templateId: capacity.template.id, skuCode: capacity.skuCode, capacityLbPerHour: capacity.capacityLbPerHour, isPrimary: capacity.isPrimary, isActive: capacity.isActive }
            : { templateId: presetTemplate, skuCode: params.get("skuCode")?.trim().toUpperCase() ?? "", capacityLbPerHour: presetCapacity, isPrimary: params.get("isPrimary") === "true", isActive: true },
    })
    const { errors } = formState
    // Selector con búsqueda: hay ~50 líneas y se busca por código de línea (1LNDTA), plantilla o nombre.
    const templateOptions: SearchableSelectOption[] = (templates.data?.templates ?? []).map(template => {
        const label = `${template.code} · ${template.displayName} · ${template.shift} · ${template.lineName}`
        return { value: template.id, label, searchText: label }
    })
    useUnsavedChangesWarning(formState.isDirty && !isSaving && !formState.isSubmitting && !formState.isSubmitSuccessful)
    const value = useWatch({ control, name: "capacityLbPerHour" })
    const active = useWatch({ control, name: "isActive" })
    const valueChanged = !!capacity && Number.isFinite(value) && value !== capacity.capacityLbPerHour
    const changed = !!capacity && (valueChanged || active !== capacity.isActive)
    const amount = (number: number) => number.toLocaleString(numberLocale(i18n.language), { maximumFractionDigits: 4 })
    const error = (field: keyof LineCapacityFormValues) => transformationFieldError(t, errors[field] as FieldError | undefined)
    const submit = handleSubmit(async values => {
        if (changed && capacity.transformationCount > 0 && !await confirm({ title: t("lineCapacity.inline.save"), message: t("lineCapacity.recalculationWarning", { count: capacity.transformationCount }), confirmLabel: t("lineCapacity.inline.save") })) {
            // A cancelled attempt is not a successful save: keep RHF's unsaved-change protection active.
            throw new Error("Line capacity confirmation cancelled")
        }
        return onSubmit(values)
    })
    const fixed = "flex min-h-control items-center rounded-control bg-canvas px-3 text-sm font-medium text-ink-900"
    return <form onSubmit={event => { void submit(event).catch(() => {}) }} noValidate>
        <div className="grid gap-x-6 md:grid-cols-2">
            <FormField label={t("lineCapacity.template")} htmlFor="capacity-template" error={error("templateId")} required>
                {capacity
                    ? <div><p id="capacity-template" className={fixed}>{capacity.template.lineCode || capacity.template.code} · {capacity.template.lineName} · {capacity.template.shift}</p>
                        <Link className="mt-1 inline-block py-1 text-sm font-medium underline" to={`${LINE_CAPACITIES_PATH}/create?${new URLSearchParams({ skuCode: capacity.skuCode, capacityLbPerHour: String(capacity.capacityLbPerHour), isPrimary: String(capacity.isPrimary), replace: String(capacity.id) })}`}>{t("lineCapacity.replaceTemplate")}</Link></div>
                    : <Controller control={control} name="templateId" render={({ field }) => <SearchableSelect inputId="capacity-template"
                        placeholder={templates.isLoading ? t("common.loading") : t("transformationOperation.templateSearch")}
                        isLoading={templates.isLoading} isClearable hasError={!!errors.templateId} options={templateOptions} maxMenuHeight={260}
                        value={templateOptions.find(option => option.value === field.value) ?? null}
                        filterOption={(option, input) => (option.data.searchText ?? option.label).toLowerCase().includes(input.trim().toLowerCase())}
                        onChange={option => field.onChange(option ? option.value : undefined)} onBlur={field.onBlur} />} />}
                {!capacity && <TemplateCatalogActions onRefresh={() => { void templates.refetch() }} isRefreshing={templates.isFetching} />}
                <p className="mt-1.5 text-xs text-ink-600">{t(capacity ? "lineCapacity.templateFixedHint" : "lineCapacity.templateHint")}</p>
            </FormField>
            <FormField label={t("lineCapacity.sku")} htmlFor="capacity-sku" error={error("skuCode")} required>
                {capacity
                    ? <p id="capacity-sku" className={fixed}>{capacity.skuCode}{capacity.skuName ? ` · ${capacity.skuName}` : ""}</p>
                    : <Input id="capacity-sku" autoComplete="off" maxLength={SKU_CODE_MAX} className="uppercase" hasError={!!errors.skuCode} {...register("skuCode")} />}
                <p className="mt-1.5 text-xs text-ink-600">{t("lineCapacity.skuHint")}</p>
            </FormField>
            <FormField label={t("lineCapacity.capacity")} htmlFor="capacity-value" error={error("capacityLbPerHour")} required>
                <Input id="capacity-value" type="number" step="any" min="0" inputMode="decimal" hasError={!!errors.capacityLbPerHour} {...register("capacityLbPerHour", { setValueAs: toOptionalNumber })} />
                <p className="mt-1.5 text-xs text-ink-600">{t("lineCapacity.capacityHint")}</p>
            </FormField>
        </div>
        <label className="flex min-h-11 items-center gap-2 text-sm text-ink-900"><input type="checkbox" {...register("isPrimary")} />{t("lineCapacity.primaryLabel")}</label>
        <p className="mb-3 text-xs text-ink-600">{t("lineCapacity.primaryHint")}</p>
        <label className="mb-5 flex min-h-11 items-center gap-2 text-sm text-ink-900"><input type="checkbox" {...register("isActive")} />{t("lineCapacity.activeLabel")}</label>
        {changed && capacity.transformationCount > 0 && <div role="status" className="mb-5 flex gap-3 rounded-control border border-warning-border bg-warning-bg p-3 text-sm text-ink-900">
            <AlertTriangle size={18} className="mt-0.5 shrink-0 text-warning" aria-hidden="true" />
            <div className="space-y-1">
                {valueChanged && <p>{t("lineCapacity.valueChange", { from: amount(capacity.capacityLbPerHour), to: amount(value) })}</p>}
                <p>{t("lineCapacity.recalculationWarning", { count: capacity.transformationCount })}</p>
            </div>
        </div>}
        <MissingFieldsNotice errors={errors} labels={{ templateId: t("lineCapacity.template"), skuCode: t("lineCapacity.sku"), capacityLbPerHour: t("lineCapacity.capacity") }} show={formState.isSubmitted && Object.keys(errors).length > 0} />
        <Button type="submit" disabled={isSaving}>{isSaving ? t("common.saving") : t("common.save")}</Button>
    </form>
}

export function EditLineCapacityPage() {
    const { t } = useTranslation()
    const navigate = useNavigate()
    const queryClient = useQueryClient()
    const rawId = useParams().capacityId
    const id = rawId ? Number(rawId) : undefined
    const detail = useQuery({ queryKey: ["lineCapacities", "detail", id], queryFn: () => getLineCapacityAPI(id!), enabled: id != null, retry: false })
    const capacity = detail.data
    const [params] = useSearchParams()
    const replaceId = Number(params.get("replace")) || undefined
    const [failure, setFailure] = useState<string | null>(null)
    const mutation = useMutation({
        mutationFn: (values: LineCapacityInput) => capacity
            ? updateLineCapacityAPI(capacity.id, { capacityLbPerHour: values.capacityLbPerHour, isPrimary: values.isPrimary, isActive: values.isActive, expectedVersion: capacity.revision })
            : createLineCapacityAPI(values),
        onSuccess: async response => {
            if (!response) return
            // Reemplazo de plantilla: la fila nueva ya existe; se desactiva la anterior (si una ruta la usa, se avisa).
            if (!capacity && replaceId) {
                try {
                    const previous = await getLineCapacityAPI(replaceId)
                    if (previous?.isActive) await updateLineCapacityAPI(previous.id, { capacityLbPerHour: previous.capacityLbPerHour, isPrimary: false, isActive: false, expectedVersion: previous.revision })
                } catch (error) {
                    toast.success(response.message)
                    setFailure(`${t("lineCapacity.replaceKeptOld")} ${error instanceof Error ? error.message : ""}`)
                    for (const key of ["lineCapacities", "operationOptions"]) queryClient.invalidateQueries({ queryKey: [key] })
                    return
                }
            }
            // Un rendimiento nuevo o cambiado recalcula transformaciones y el costo del catálogo.
            for (const key of ["lineCapacities", "operationOptions", "operationConfigurations", "rawMaterialTransformations", "rawMaterials", "rawMaterial"]) queryClient.invalidateQueries({ queryKey: [key] })
            toast.success(response.message)
            navigate(LINE_CAPACITIES_PATH)
        },
        onError: error => { setFailure(error instanceof Error ? error.message : null); showErrorToast(error) },
    })
    return <PageContainer wide>
        <div className="mx-auto max-w-5xl">
            <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <h1 className="text-2xl font-semibold text-ink-900">{t(id != null ? "lineCapacity.editTitle" : "lineCapacity.createTitle")}</h1>
                <Link to={LINE_CAPACITIES_PATH} className={buttonClassName("secondary")}>{t("common.back")}</Link>
            </div>
            <Card>
                {detail.isLoading && <p className="text-ink-600">{t("common.loading")}</p>}
                {detail.isError && <p className="text-danger">{t("common.loadError")}</p>}
                {failure && <div role="alert" className="mb-5 rounded-control border border-danger p-3 text-sm text-ink-900">
                    <p className="break-words">{failure}</p>
                    <Link to={OPERATION_SETTINGS_PATH} className="mt-1 inline-block py-1 font-medium underline">{t("lineCapacity.openRoutes")}</Link>
                </div>}
                {(id == null || capacity) && <LineCapacityForm key={capacity ? `${capacity.id}:${capacity.revision}` : "new"} capacity={capacity} isSaving={mutation.isPending} onSubmit={values => mutation.mutateAsync(values)} />}
            </Card>
        </div>
    </PageContainer>
}
