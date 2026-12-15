import { useConfirm } from "@/shared/hook/useConfirm"
import { StageCapacityInlineEditor } from "@/feature/rawMaterialTransformation/component/stageCapacityInlineEditor.component"
import { TemplateCatalogActions } from "@/feature/rawMaterialTransformation/component/templateCatalogActions.component"
import { MissingFieldsNotice } from "@/shared/component/missingFieldsNotice.component"
import { useUnsavedChangesWarning } from "@/shared/hook/useUnsavedChangesWarning"
import { useEffect, useRef, useState } from "react"
import { useForm, useFieldArray, useWatch } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { useTranslation } from "react-i18next"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { OPERATION_STAGES, PRODUCT_STATES, operationConfigurationSchema } from "@/feature/rawMaterialTransformation/schema/transformationOperation.schema"
import type { OperationConfiguration, OperationConfigurationValues, OperationRate, OperationTemplate } from "@/feature/rawMaterialTransformation/schema/transformationOperation.schema"
import { saveOperationConfigurationAPI, getOperationOptionsAPI } from "@/feature/rawMaterialTransformation/api/transformationConfiguration.api"
import { getLineCapacitiesForSkuAPI } from "@/feature/rawMaterialTransformation/api/lineCapacity.api"
import { getUnprocessedRawMaterialsAPI } from "@/feature/rawMaterialTransformation/api/unprocessedRawMaterial.api"
import { Input } from "@/shared/component/input.component"
import { Select } from "@/shared/component/select.component"
import { Button } from "@/shared/component/button.component"
import { FormField } from "@/shared/component/formField.component"
import { showErrorToast } from "@/shared/i18n/showErrorToast"
import { SearchableSelect } from "@/shared/component/searchableSelect.component"
import { ConfigurationSourceSelect } from "@/feature/rawMaterialTransformation/component/configurationSourceSelect.component"
import { operationBoardTotal, operationStagePreview, templateHourlyCost } from "@/feature/rawMaterialTransformation/util/operationStagePreview"
import { numberLocale } from "@/shared/format/number"

import { Link } from "react-router-dom"
import { usePermission } from "@/shared/auth/usePermission"
import { buttonClassName } from "@/shared/utils/buttonClassName"

// Energía no trabaja por turno: no se muestra el turno técnico de su línea.
const templateLabel = (template: OperationTemplate) => [template.code, template.displayName, (template as { resourceType?: string }).resourceType === "energy" ? null : template.shift].filter(Boolean).join(" · ")

type Props = { initialValues?: OperationConfigurationValues; configuration?: OperationConfiguration; templates: OperationTemplate[]; rate?: OperationRate | null; sourceCode?: string; targetCode?: string; sourceName?: string; targetName?: string; onSaved: (configuration: OperationConfiguration) => void; onCancel: () => void; onRefreshTemplates?: () => void; isRefreshingTemplates?: boolean }
export function OperationConfigurationEditor({ configuration, initialValues, templates, rate, sourceCode = "", targetCode = "", sourceName = "", targetName = "", onSaved, onCancel, onRefreshTemplates, isRefreshingTemplates }: Readonly<Props>) {
    const { t, i18n } = useTranslation()
    const { hasPermission } = usePermission()
    const confirm = useConfirm()
    const queryClient = useQueryClient()
    const editorRef = useRef<HTMLDivElement>(null)
    const summaryRef = useRef<HTMLDivElement>(null)
    useEffect(() => {
        const editor = editorRef.current, summary = summaryRef.current
        if (!editor || !summary) return
        const updateHeight = () => editor.style.setProperty("--operation-summary-height", `${summary.getBoundingClientRect().height}px`)
        updateHeight()
        const observer = new ResizeObserver(updateHeight)
        observer.observe(summary)
        return () => observer.disconnect()
    }, [])
    const { register, control, handleSubmit, setValue, setError, clearErrors, formState } = useForm<OperationConfigurationValues>({
        resolver: zodResolver(operationConfigurationSchema), defaultValues: initialValues ?? (configuration ? { ...configuration, expectedVersion: configuration.revision,
            stages: configuration.stages.map(({ stage, templateId }) => ({ stage, templateId })) }
            : { displayName: "", sourceCode, sourceName, targetCode, targetName, isActive: true, expectedVersion: 0, stages: [] }),
    })
    const { errors } = formState
    const { fields, append, remove } = useFieldArray({ control, name: "stages" })
    const remainingStages = OPERATION_STAGES.filter(stage => !fields.some(field => field.stage === stage))
    const [focusStage, setFocusStage] = useState<number | null>(null)
    const addStage = (stage: typeof OPERATION_STAGES[number]) => {
        append({ stage, templateId: Number.NaN }, { shouldFocus: false })
        setFocusStage(fields.length)
    }
    useEffect(() => {
        if (focusStage === null) return
        document.getElementById(`configuration-stage-${focusStage}`)?.scrollIntoView({ behavior: "smooth", block: "start" })
        document.getElementById(`stage-template-${focusStage}`)?.focus({ preventScroll: true })
        setFocusStage(null)
    }, [focusStage, fields.length])
    const values = useWatch({ control })
    const targetState = values.targetState ?? configuration?.targetState
    const selectedSource = (values.sourceCode ?? "").trim()
    // Lb/h de cada etapa: del catálogo "Rendimientos por línea", línea + SKU de salida de esta ruta.
    const selectedTarget = (values.targetCode ?? "").trim()
    const matching = useQuery({ queryKey: ["operationOptions", "identity", selectedSource.toLowerCase(), selectedTarget.toLowerCase()],
        queryFn: () => getOperationOptionsAPI({ sourceCode: selectedSource, targetCode: selectedTarget }), enabled: !!selectedSource && !!selectedTarget, retry: false })
    const otherRoutes = (matching.data?.configurations ?? []).filter(row => row.isActive && row.id !== configuration?.id)
    const sourceLookup = useQuery({ queryKey: ["unprocessedRawMaterials", "search", selectedSource], queryFn: () => getUnprocessedRawMaterialsAPI({ page: 1, limit: 20, search: selectedSource }),
        enabled: selectedSource !== "", retry: false })
    const source = sourceLookup.data?.data.find(row => row.code.toLowerCase() === selectedSource.toLowerCase()) ?? null
    const sourceYield = source?.yieldPercentage ?? undefined
    const skuKey = selectedTarget.toUpperCase()
    const capacities = useQuery({ queryKey: ["lineCapacities", "sku", skuKey], queryFn: () => getLineCapacitiesForSkuAPI(skuKey), enabled: skuKey !== "", retry: false })
    const capacityOf = (row?: { templateId?: number }) => capacities.data?.find(item => item.isActive && item.template.id === row?.templateId)
    // Las lb/h se miden en libras del SKU de salida: la conversión de cada etapa es 100 % (2026-12-14).
    const conversionOf = (capacity?: { capacityLbPerHour: number }) => capacity ? 100 : undefined
    // Al guardar: cada etapa de una ruta activa necesita el rendimiento vigente de su línea con el SKU de salida.
    const [previousTemplatesKept, setPreviousTemplatesKept] = useState<Set<string>>(() => new Set())
    const [blocked, setBlocked] = useState(false)
    // La ruta lista para enviar (sin % por etapa); null si a una etapa le falta su rendimiento.
    const prepareRoute = (form: OperationConfigurationValues): OperationConfigurationValues | null => {
        if (form.isActive && form.stages.some(stage => !capacityOf(stage))) return null
        return { ...form, stages: form.stages.map(({ stage, templateId }) => ({ stage, templateId })) }
    }
    // Valida el formulario de la ruta (mismos avisos que "Guardar") y la devuelve preparada, o null.
    const validatedRoute = () => new Promise<OperationConfigurationValues | null>(resolve => {
        void handleSubmit(form => {
            clearErrors("root")
            const prepared = prepareRoute(form)
            setBlocked(!prepared)
            if (!prepared) setError("root", { type: "manual" })
            resolve(prepared)
        }, () => resolve(null))().catch(() => resolve(null))
    })
    const submit = async () => {
        const prepared = await validatedRoute()
        if (prepared) await mutation.mutateAsync(prepared)
    }
    const mutation = useMutation({ mutationFn: (values: OperationConfigurationValues) => saveOperationConfigurationAPI(values, configuration?.id),
        onSuccess: result => {
            if (!result) return
            queryClient.invalidateQueries({ queryKey: ["operationConfigurations"] })
            queryClient.invalidateQueries({ queryKey: ["operationOptions"] })
            onSaved(result.data)
        }, onError: showErrorToast })
    useUnsavedChangesWarning(formState.isDirty && !mutation.isPending && !formState.isSubmitting && !formState.isSubmitSuccessful)
    const capacityBlocked = values.isActive && (values.stages ?? []).some(stage => !capacityOf(stage))
    useEffect(() => {
        if (blocked && !capacityBlocked) { setBlocked(false); clearErrors("root") }
    }, [blocked, capacityBlocked, clearErrors])
    const reasons = blocked && capacityBlocked ? [t("lineCapacity.editorBlocked")] : []
    const errorText = t("transformationOperation.validation")
    const number = (value: number, decimals: number) => value.toLocaleString(numberLocale(i18n.language), { maximumFractionDigits: decimals })
    // Quetzales por hora siempre con dos decimales (Q 526.70, Q 0.00).
    const money = (value: number) => value.toLocaleString(numberLocale(i18n.language), { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    const typed = (value: unknown, decimals: number, suffix = "") => typeof value === "number" && Number.isFinite(value) ? `${number(value, decimals)}${suffix}` : "—"
    // Pizarrón: A, % y B de cada fila -> C y Costo lb. B sale de la plantilla elegida.
    const board = fields.map((field, index) => {
        const row = values.stages?.[index]
        const template = templates.find(template => template.id === row?.templateId)
        const capacity = capacityOf(row)
        return { key: field.id, stage: field.stage, row, template, capacity, preview: operationStagePreview(capacity?.capacityLbPerHour, conversionOf(capacity), template ? templateHourlyCost(template) : undefined, rate?.gtqPerUsd) }
    })
    const total = operationBoardTotal(board.map(item => item.preview))
    const textFields = ["displayName", "targetCode", "targetName"] as const
    const generalFields = <div className="grid gap-x-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
                <FormField label={t("transformationOperation.sourceMaterial")} htmlFor="config-sourceCode" required error={errors.sourceCode || errors.sourceName ? errorText : undefined}>
                    <ConfigurationSourceSelect code={values.sourceCode ?? ""} name={values.sourceName ?? ""} hasError={!!errors.sourceCode} onSelect={source => {
                        setValue("sourceCode", source.code, { shouldDirty: true, shouldValidate: true })
                        setValue("sourceName", source.displayName, { shouldDirty: true, shouldValidate: true })
                    }} />
                </FormField>
            </div>
            {textFields.map(field => <FormField key={field} label={t(`transformationOperation.${field}`)} htmlFor={`config-${field}`} required error={errors[field] ? errorText : undefined}>
                <Input id={`config-${field}`} {...register(field)} />
            </FormField>)}
            <FormField label={t("transformationOperation.targetState")} htmlFor="config-target-state" required error={errors.targetState ? errorText : undefined}>
                <Select id="config-target-state" {...register("targetState")}>
                    <option value="">{t("common.selectPlaceholder")}</option>
                    {PRODUCT_STATES.map(state => <option key={state} value={state}>{t(`transformationOperation.states.${state}`)}</option>)}
                </Select>
            </FormField>
        </div>
    return <div ref={editorRef} className="space-y-5" onKeyDown={event => {
        if (event.key === "Enter" && event.target instanceof HTMLInputElement) { event.preventDefault(); event.stopPropagation(); void submit().catch(() => {}) }
    }}>
        {configuration && hasPermission("transformationSettings:create") && <Link to={`/admin/production-parameters/create?from=${configuration.id}`} className={buttonClassName("secondary")}>{t("duplication.action")}</Link>}
        {otherRoutes.length > 0 && <p role="status" className="break-words rounded-control border border-warning-border bg-warning-bg p-3 text-sm text-ink-900">{t("transformationOperation.existingRoutes", { names: otherRoutes.map(row => row.displayName).join(", ") })}</p>}
        {matching.isError && <p role="status" className="text-sm text-ink-600">{t("transformationOperation.routeCheckFailed")}</p>}
        <div ref={summaryRef} className="sticky top-[var(--admin-header-height,77px)] z-20 flex min-w-0 flex-wrap gap-x-3 gap-y-1 rounded-control border border-line bg-surface p-3 text-sm tabular-nums text-ink-900 shadow-panel" role="status">
            <strong>{t("transformationOperation.stickyTotal")}</strong>
            <span>{total ? `Q ${number(total.costGtqPerPound, 4)}` : "—"} · {total?.costUsdPerPound != null ? `$ ${number(total.costUsdPerPound, 6)}` : "—"}</span>
        </div>
        <p className="text-sm text-ink-600">{t("transformationOperation.configurationHint")}</p>
        {configuration ? <>
            <p className="text-sm font-medium text-ink-900">{t("transformationOperation.normalizedTo", { state: t(`transformationOperation.states.${configuration.targetState}`) })}</p>
            <details className="rounded-control border border-line p-4" open={textFields.some(field => !!errors[field]) || !!errors.sourceCode || !!errors.sourceName || !!errors.targetState || undefined}>
                <summary className="cursor-pointer py-2 text-sm font-medium text-ink-900">{t("transformationOperation.productDetails")}</summary><div className="mt-3">{generalFields}</div>
            </details>
        </> : generalFields}
        <p className="rounded-control border border-info-border bg-info-bg p-3 text-sm text-ink-900">{t("transformationOperation.conversionHint")}</p>
        <div className="space-y-4">
            {fields.map((field, index) => {
                const { template, preview, capacity } = board[index]
                const row = values.stages?.[index]
                const error = errors.stages?.[index]
                return <div key={field.id} id={`configuration-stage-${index}`} className="scroll-mt-[calc(var(--admin-header-height,77px)+var(--operation-summary-height,48px)+1rem)] rounded-control border border-line bg-canvas p-4">
                    <div className="mb-3 flex items-center justify-between gap-3">
                        <strong className="scroll-mt-[calc(var(--admin-header-height,77px)+var(--operation-summary-height,48px)+1rem)]" id={`configuration-stage-heading-${index}`}>{t(`transformationOperation.stages.${field.stage}`)}</strong>
                        <Button variant="secondary" onClick={() => remove(index)}>{t("transformationOperation.removeStage")}</Button>
                    </div>
                    <div className="grid gap-x-4 sm:grid-cols-2">
                        <FormField label={t("transformationOperation.template")} htmlFor={`stage-template-${index}`} required error={error?.templateId ? errorText : undefined}>
                            {/* Plantilla con búsqueda (2026-12-02): se escribe código o nombre y se elige de la lista. */}
                            <SearchableSelect inputId={`stage-template-${index}`} aria-label={t("transformationOperation.template")}
                                placeholder={t("transformationOperation.templateSearch")} hasError={!!error?.templateId} isClearable
                                options={[
                                    ...(!template && Number.isFinite(field.templateId) ? [{ value: field.templateId, label: t("transformationOperation.unavailableTemplate", { id: field.templateId }) }] : []),
                                    ...templates.map(item => ({ value: item.id, label: templateLabel(item) })),
                                ]}
                                value={row?.templateId && Number.isFinite(row.templateId)
                                    ? { value: row.templateId, label: template ? templateLabel(template) : t("transformationOperation.unavailableTemplate", { id: row.templateId }) } : null}
                                onChange={option => {
                                    if (row?.templateId) setPreviousTemplatesKept(previous => new Set(previous).add(field.id))
                                    setValue(`stages.${index}.templateId`, option ? option.value : Number.NaN, { shouldDirty: true, shouldValidate: formState.isSubmitted })
                                }}
                                noOptionsMessage={() => t("transformationOperation.templateNotFound")} />
                            <TemplateCatalogActions onRefresh={onRefreshTemplates ?? (() => { void queryClient.refetchQueries({ queryKey: ["operationOptions", "maintenance"] }) })} isRefreshing={isRefreshingTemplates} />
                        </FormField>
                        <div id={`stage-capacity-${index}`} className="mb-5 min-w-0">
                            <span className="mb-1.5 block text-sm font-medium text-ink-900">{t("transformationOperation.capacity")}</span>
                            {!skuKey ? <p className="text-sm text-ink-600">{t("lineCapacity.inline.skuMissing")}</p>
                                : row?.templateId && Number.isFinite(row.templateId) && !capacities.isLoading && !capacities.isError
                                ? <StageCapacityInlineEditor key={`${skuKey}:${row.templateId}:${capacity?.id ?? "new"}:${capacity?.revision ?? 0}`}
                                    skuCode={skuKey} templateId={row.templateId} capacity={capacity} onSaved={() => clearErrors("root")}
                                    manHours={{ targetState, recoveryPercentage: sourceYield,
                                        hourlyCostGtq: (() => { const template = templates.find(item => item.id === row.templateId); return template ? templateHourlyCost(template) : undefined })() }} />
                                : <p className="text-sm text-ink-600">{t(capacities.isError ? "common.loadError" : capacities.isLoading ? "common.loading" : "lineCapacity.missingShort")}</p>}
                            {(previousTemplatesKept.has(field.id) || configuration?.stages.some(stage => stage.stage === field.stage && stage.templateId !== row?.templateId))
                                && <p className="mt-2 text-xs text-ink-600">{t("lineCapacity.inline.previousKept")}</p>}
                        </div>
                    </div>
                    {template && <p className="text-sm text-ink-600">{template.lineName} · {template.shift} · {t("transformationOperation.revision", { value: template.revision })}</p>}
                    {template && template.includedPositions !== undefined && <p className="mt-1 text-sm font-medium text-ink-900">
                        {template.resourceType && template.resourceType !== "labor" ? t("transformationOperation.noStaff") : t("transformationOperation.staffCount", { count: template.includedPositions })}</p>}
                    <p className="mt-2 rounded-control bg-surface px-3 py-2 text-sm tabular-nums text-ink-900">{preview && template
                        ? t("transformationOperation.stagePreview", { equivalent: number(preview.equivalentLbPerHour, 2), hourly: money(templateHourlyCost(template)), gtq: number(preview.costGtqPerPound, 4) })
                            + (preview.costUsdPerPound !== null ? ` ≈ USD ${number(preview.costUsdPerPound, 6)}` : "")
                        : t("transformationOperation.stagePreviewPending")}</p>
                </div>
            })}
        </div>
        {/* Botones de etapas justo debajo de la última etapa (2026-12-02): antes quedaban bajo el tablero y había que
            bajar cada vez más para agregar la siguiente. La etapa nueva recibe el foco en su plantilla. */}
        {remainingStages.length > 0 && <div className="flex flex-wrap gap-2">
            {remainingStages.map(stage => <Button key={stage} variant="secondary" onClick={() => addStage(stage)}>{t("transformationOperation.addStage", { stage: t(`transformationOperation.stages.${stage}`) })}</Button>)}
        </div>}
        {fields.length > 0 && <section aria-labelledby="operation-board-title" className="space-y-2">
            <div className="flex flex-wrap items-end justify-between gap-3">
                <h3 id="operation-board-title" className="text-base font-semibold text-ink-900">{t("transformationOperation.boardTitle")}</h3>
            </div>
            <div className="overflow-x-auto rounded-control border border-line">
                <table className="w-full min-w-[720px] text-left text-sm text-ink-900">
                    <thead className="bg-canvas"><tr>{["template", "capacity", "hourlyCost", "equivalent", "costPerPoundGtq", "unitCost"].map(key =>
                        <th key={key} className="p-3 font-medium">{t(`transformationOperation.${key}`)}</th>)}</tr></thead>
                    <tbody>{board.map(({ key, stage, template, capacity, preview }) => <tr key={key} className="border-t border-line tabular-nums">
                        <td className="p-3"><strong>{t(`transformationOperation.stages.${stage}`)}</strong><span className="block text-xs text-ink-600">{template?.code ?? "—"}</span></td>
                        <td className="p-3">{typed(capacity?.capacityLbPerHour, 2)}</td>
                        <td className="p-3">{template ? <>Q {money(templateHourlyCost(template))}{templateHourlyCost(template) !== template.hourlyCostGtq && <span className="block text-xs text-ink-600">{t("transformationOperation.hourlyBreakdown", { labor: money(template.hourlyCostGtq), equipment: money(templateHourlyCost(template) - template.hourlyCostGtq) })}</span>}</> : "—"}</td>
                        <td className="p-3">{preview ? number(preview.equivalentLbPerHour, 2) : "—"}</td>
                        <td className="p-3">{preview ? `Q ${number(preview.costGtqPerPound, 4)}` : "—"}</td>
                        <td className="p-3 font-semibold">{preview?.costUsdPerPound != null ? `$ ${number(preview.costUsdPerPound, 6)}` : "—"}</td>
                    </tr>)}</tbody>
                    <tfoot><tr className="border-t-2 border-line bg-canvas font-semibold tabular-nums">
                        <td className="p-3" colSpan={4}>{t("transformationOperation.boardTotal")}</td>
                        <td className="p-3">{total ? `Q ${number(total.costGtqPerPound, 4)}` : "—"}</td>
                        <td className="p-3">{total?.costUsdPerPound != null ? `$ ${number(total.costUsdPerPound, 6)}` : "—"}</td>
                    </tr></tfoot>
                </table>
            </div>
            <p className="text-xs text-ink-600">{rate
                ? t("transformationOperation.boardHint", { rate: number(rate.gtqPerUsd, 4), source: rate.source })
                : t("transformationOperation.boardNoRate")}</p>
        </section>}
        <label className="flex min-h-11 items-center gap-2 text-sm text-ink-900"><input type="checkbox" {...register("isActive")} />{t("transformationOperation.activeConfiguration")}</label>
        {errors.stages && !formState.isSubmitted && <p role="alert" className="text-sm text-danger">{errorText}</p>}
        {blocked && capacityBlocked && <p role="alert" className="text-sm text-danger">{t("lineCapacity.editorBlocked")}</p>}
        <MissingFieldsNotice errors={errors} labels={{ root: t("lineCapacity.editorBlocked"), ...Object.fromEntries(["displayName", "sourceCode", "sourceName", "targetCode", "targetName", "targetState", "stages"].map(key => [key, t(`transformationOperation.${key === "stages" ? "stagesLabel" : key}`)])) }}
            reasons={reasons} show={formState.isSubmitted && (Object.keys(errors).length > 0 || reasons.length > 0)} />
        {/* Rutas = solo etapas (decisión del dueño, 2026-12-03): el costo de la MP procesada (tipo, flete, empaques,
            otros costos) se captura en Transformación de MP, que carga estas etapas. */}
        {mutation.isError && <p role="alert" className="break-words text-sm text-danger">{mutation.error.message}</p>}
        <div className="flex flex-wrap justify-end gap-3">
            <Button variant="secondary" onClick={async () => { if (!formState.isDirty || mutation.isSuccess || await confirm({ title: t("common.unsavedChangesTitle"), message: t("common.unsavedChanges"), confirmLabel: t("common.leave"), tone: "danger" })) onCancel() }}>{t("common.cancel")}</Button>
            <Button disabled={mutation.isPending} onClick={() => { void submit().catch(() => {}) }}>{mutation.isPending ? t("common.loading") : t("common.save")}</Button>
        </div>
    </div>
}
