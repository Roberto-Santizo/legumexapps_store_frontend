import { useConfirm } from "@/shared/hook/useConfirm"
import { defaultInputState } from "@/feature/rawMaterialTransformation/util/lineCapacityDefaults"
import { readRemembered, writeRemembered } from "@/shared/utils/rememberedValues"
import { useUnsavedChangesWarning } from "@/shared/hook/useUnsavedChangesWarning"
import { MissingFieldsNotice } from "@/shared/component/missingFieldsNotice.component"
import { TemplateCatalogActions } from "@/feature/rawMaterialTransformation/component/templateCatalogActions.component"
import { useEffect, useState } from "react"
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
import { getUnprocessedRawMaterialsAPI } from "@/feature/rawMaterialTransformation/api/unprocessedRawMaterial.api"
import { OPERATION_STAGES, PRODUCT_STATES, lineCapacityFormSchema } from "@/feature/rawMaterialTransformation/schema/transformationOperation.schema"
import type { LineCapacity, LineCapacityFormValues } from "@/feature/rawMaterialTransformation/schema/transformationOperation.schema"
import { LINE_CAPACITIES_PATH, OPERATION_SETTINGS_PATH } from "@/feature/rawMaterialTransformation/constant/transformationOperation.constant"
import { useUnprocessedRawMaterialSearch } from "@/feature/rawMaterialTransformation/hook/useUnprocessedRawMaterialSearch"
import { transformationFieldError } from "@/feature/rawMaterialTransformation/util/transformationFieldError"
import { Button } from "@/shared/component/button.component"
import { Card } from "@/shared/component/card.component"
import { FormField } from "@/shared/component/formField.component"
import { Input } from "@/shared/component/input.component"
import { PageContainer } from "@/shared/component/pageContainer.component"
import { SearchableSelect } from "@/shared/component/searchableSelect.component"
import { Select } from "@/shared/component/select.component"
import { toOptionalNumber } from "@/shared/form/toOptionalNumber"
import { showErrorToast } from "@/shared/i18n/showErrorToast"
import { buttonClassName } from "@/shared/utils/buttonClassName"
import { numberLocale } from "@/shared/format/number"

function rememberedInputState(stage: LineCapacityFormValues["stage"]) {
    const remembered = readRemembered(`lineCapacity.inputState.${stage}`)
    return PRODUCT_STATES.find(state => state === remembered) ?? defaultInputState(stage)
}

type FormProps = { capacity?: LineCapacity; isSaving: boolean; onSubmit: (values: LineCapacityFormValues) => void | Promise<unknown> }

// Origen, plantilla y etapa identifican el rendimiento y solo se eligen al crear. Al editar se cambian
// las lb/h, el estado en que se miden y si está activo; eso recalcula las transformaciones que lo usan.
export function LineCapacityForm({ capacity, isSaving, onSubmit }: Readonly<FormProps>) {
    const { t, i18n } = useTranslation()
    const [params] = useSearchParams()
    const confirm = useConfirm()
    const sources = useUnprocessedRawMaterialSearch()
    const templates = useQuery({ queryKey: ["operationOptions", "maintenance"], queryFn: getOperationMaintenanceOptionsAPI, enabled: !capacity, retry: false })
    const presetSource = params.get("sourceCode")?.trim() ?? ""
    const preset = useQuery({ queryKey: ["unprocessedRawMaterials", "search", presetSource], queryFn: () => getUnprocessedRawMaterialsAPI({ page: 1, limit: 20, search: presetSource }),
        enabled: !capacity && presetSource !== "", retry: false })
    const presetStage = OPERATION_STAGES.find(stage => stage === params.get("stage"))
    const presetTemplate = Number(params.get("templateId")) || undefined
    const presetState = PRODUCT_STATES.find(state => state === params.get("inputState"))
    const presetCapacity = Number(params.get("capacityLbPerHour")) || undefined
    const { register, control, handleSubmit, setValue, getValues, formState } = useForm<LineCapacityFormValues>({
        resolver: zodResolver(lineCapacityFormSchema),
        defaultValues: capacity
            ? { unprocessedRawMaterialId: capacity.source.id, templateId: capacity.template.id, stage: capacity.stage, inputState: capacity.inputState, capacityLbPerHour: capacity.capacityLbPerHour, isActive: capacity.isActive }
            : { stage: presetStage, templateId: presetTemplate, inputState: presetState ?? (presetStage ? rememberedInputState(presetStage) : "raw_material"), capacityLbPerHour: presetCapacity, isActive: true },
    })
    const { errors } = formState
    useUnsavedChangesWarning(formState.isDirty && !isSaving && !formState.isSubmitting && !formState.isSubmitSuccessful)
    const presetMatch = preset.data?.data.find(row => row.code.toLowerCase() === presetSource.toLowerCase())
    useEffect(() => {
        if (presetMatch && getValues("unprocessedRawMaterialId") === undefined) setValue("unprocessedRawMaterialId", presetMatch.id)
    }, [presetMatch, getValues, setValue])
    const value = useWatch({ control, name: "capacityLbPerHour" })
    const state = useWatch({ control, name: "inputState" })
    const active = useWatch({ control, name: "isActive" })
    const changed = !!capacity && ((Number.isFinite(value) && value !== capacity.capacityLbPerHour) || state !== capacity.inputState || active !== capacity.isActive)
    const amount = (number: number) => number.toLocaleString(numberLocale(i18n.language), { maximumFractionDigits: 4 })
    const error = (field: keyof LineCapacityFormValues) => transformationFieldError(t, errors[field] as FieldError | undefined)
    // La opción elegida se conserva aunque cambie la búsqueda: si no, el selector se ve vacío después de elegir.
    const [chosenSource, setChosenSource] = useState<{ value: number; label: string } | null>(null)
    const pinned = [chosenSource, presetMatch ? { value: presetMatch.id, label: `${presetMatch.code} · ${presetMatch.displayName}` } : null]
        .filter((option): option is { value: number; label: string } => !!option && !sources.options.some(item => item.value === option.value))
    const sourceOptions = [...new Map([...pinned, ...sources.options].map(option => [option.value, option])).values()]
    const submit = handleSubmit(async values => {
        if (changed && capacity.transformationCount > 0 && !await confirm({ title: t("lineCapacity.inline.save"), message: t("lineCapacity.recalculationWarning", { count: capacity.transformationCount }), confirmLabel: t("lineCapacity.inline.save") })) {
            // A cancelled attempt is not a successful save: keep RHF's unsaved-change protection active.
            throw new Error("Line capacity confirmation cancelled")
        }
        return onSubmit(values)
    })
    return <form onSubmit={event => { void submit(event).catch(() => {}) }} noValidate>
        <div className="grid gap-x-6 md:grid-cols-2">
            <FormField label={t("lineCapacity.source")} htmlFor="capacity-source" error={error("unprocessedRawMaterialId")} required>
                {capacity
                    ? <p id="capacity-source" className="flex min-h-control items-center rounded-control border border-line bg-surface px-3 text-sm text-ink-900">{capacity.source.code} · {capacity.source.displayName}</p>
                    : <Controller control={control} name="unprocessedRawMaterialId" render={({ field }) => <SearchableSelect inputId="capacity-source" hasError={!!errors.unprocessedRawMaterialId}
                        options={sourceOptions} value={sourceOptions.find(option => option.value === field.value) ?? null} inputValue={sources.input}
                        onInputChange={(input, meta) => { if (meta.action === "input-change") sources.setInput(input) }} filterOption={null}
                        placeholder={t("lineCapacity.sourcePlaceholder")} onChange={option => { setChosenSource(option ? { value: Number(option.value), label: String(option.label) } : null); field.onChange(option?.value) }} />} />}
            </FormField>
            <FormField label={t("lineCapacity.stage")} htmlFor="capacity-stage" error={error("stage")} required>
                <Select id="capacity-stage" disabled={!!capacity} {...register("stage", { onChange: event => { const stage = OPERATION_STAGES.find(item => item === event.target.value); if (stage) setValue("inputState", rememberedInputState(stage), { shouldDirty: true }) } })}>
                    <option value="">{t("common.selectPlaceholder")}</option>
                    {OPERATION_STAGES.map(stage => <option key={stage} value={stage}>{t(`transformationOperation.stages.${stage}`)}</option>)}
                </Select>
            </FormField>
            <FormField label={t("lineCapacity.template")} htmlFor="capacity-template" error={error("templateId")} required>
                {capacity
                    ? <div><p id="capacity-template" className="flex min-h-control items-center rounded-control bg-canvas px-3 text-sm font-medium text-ink-900">{capacity.template.code} · {capacity.template.displayName} · {capacity.template.shift}</p>
                        <Link className="mt-1 inline-block py-1 text-sm font-medium underline" to={`${LINE_CAPACITIES_PATH}/create?${new URLSearchParams({ sourceCode: capacity.source.code, stage: capacity.stage, inputState: capacity.inputState, capacityLbPerHour: String(capacity.capacityLbPerHour), replace: String(capacity.id) })}`}>{t("lineCapacity.replaceTemplate")}</Link></div>
                    : <Select id="capacity-template" {...register("templateId", { setValueAs: toOptionalNumber })}>
                        <option value="">{templates.isLoading ? t("common.loading") : t("common.selectPlaceholder")}</option>
                        {(templates.data?.templates ?? []).map(template => <option key={template.id} value={template.id}>{template.code} · {template.displayName} · {template.shift} · {template.lineName}</option>)}
                    </Select>}
                {!capacity && <TemplateCatalogActions onRefresh={() => { void templates.refetch() }} isRefreshing={templates.isFetching} />}
                <p className="mt-1.5 text-xs text-ink-600">{t(capacity ? "lineCapacity.templateFixedHint" : "lineCapacity.templateHint")}</p>
            </FormField>
            <FormField label={t("lineCapacity.inputState")} htmlFor="capacity-state" error={error("inputState")} required>
                <Select id="capacity-state" {...register("inputState", { onChange: event => {
                    const stage = getValues("stage")
                    if (!capacity && stage && PRODUCT_STATES.includes(event.target.value)) writeRemembered(`lineCapacity.inputState.${stage}`, event.target.value)
                } })}>{PRODUCT_STATES.map(item => <option key={item} value={item}>{t(`transformationOperation.states.${item}`)}</option>)}</Select>
                <p className="mt-1.5 text-xs text-ink-600">{t("lineCapacity.inputStateHint")}</p>
            </FormField>
            <FormField label={t("lineCapacity.capacity")} htmlFor="capacity-value" error={error("capacityLbPerHour")} required>
                <Input id="capacity-value" type="number" step="any" min="0" inputMode="decimal" hasError={!!errors.capacityLbPerHour} {...register("capacityLbPerHour", { setValueAs: toOptionalNumber })} />
                <p className="mt-1.5 text-xs text-ink-600">{t("lineCapacity.capacityHint")}</p>
            </FormField>
        </div>
        <label className="mb-5 flex min-h-11 items-center gap-2 text-sm text-ink-900"><input type="checkbox" {...register("isActive")} />{t("lineCapacity.activeLabel")}</label>
        {changed && capacity.transformationCount > 0 && <div role="status" className="mb-5 flex gap-3 rounded-control border border-warning-border bg-warning-bg p-3 text-sm text-ink-900">
            <AlertTriangle size={18} className="mt-0.5 shrink-0 text-warning" aria-hidden="true" />
            <div className="space-y-1">
                {Number.isFinite(value) && value !== capacity.capacityLbPerHour && <p>{t("lineCapacity.valueChange", { from: amount(capacity.capacityLbPerHour), to: amount(value) })}</p>}
                <p>{t("lineCapacity.recalculationWarning", { count: capacity.transformationCount })}</p>
            </div>
        </div>}
        <MissingFieldsNotice errors={errors} labels={{ unprocessedRawMaterialId: t("lineCapacity.source"), templateId: t("lineCapacity.template"), stage: t("lineCapacity.stage"), inputState: t("lineCapacity.inputState"), capacityLbPerHour: t("lineCapacity.capacity") }} show={formState.isSubmitted && Object.keys(errors).length > 0} />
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
        mutationFn: (values: LineCapacityFormValues) => capacity
            ? updateLineCapacityAPI(capacity.id, { inputState: values.inputState, capacityLbPerHour: values.capacityLbPerHour, isActive: values.isActive, expectedVersion: capacity.revision })
            : createLineCapacityAPI(values),
        onSuccess: async response => {
            if (!response) return
            // Reemplazo de plantilla: la fila nueva ya existe; se desactiva la anterior (si una ruta la usa, se avisa).
            if (!capacity && replaceId) {
                try {
                    const previous = await getLineCapacityAPI(replaceId)
                    if (previous?.isActive) await updateLineCapacityAPI(previous.id, { inputState: previous.inputState, capacityLbPerHour: previous.capacityLbPerHour, isActive: false, expectedVersion: previous.revision })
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
