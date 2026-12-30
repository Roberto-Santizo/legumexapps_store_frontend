import { useQuery, useQueryClient } from "@tanstack/react-query"
import { useTranslation } from "react-i18next"
import { Link } from "react-router-dom"
import { useFieldArray, useWatch } from "react-hook-form"
import type { Control, FieldError, FieldErrors, UseFormRegister, UseFormSetValue } from "react-hook-form"
import { Workflow } from "lucide-react"
import { getLineCapacitiesForSkuAPI } from "@/feature/rawMaterialTransformation/api/lineCapacity.api"
import { EXCHANGE_RATE_PATH } from "@/feature/rawMaterialTransformation/constant/transformationOperation.constant"
import { MAX_ROUTE_STAGES, OPERATION_STAGES, PRODUCT_STATES } from "@/feature/rawMaterialTransformation/schema/transformationOperation.schema"
import type { OperationSnapshot } from "@/feature/rawMaterialTransformation/schema/transformationOperation.schema"
import type { RouteStageValues, TransformationFormValues } from "@/feature/rawMaterialTransformation/schema/rawMaterialTransformation.schema"
import type { ProductRouteState } from "@/feature/rawMaterialTransformation/hook/useProductRoute"
import { RouteStageRow } from "@/feature/rawMaterialTransformation/component/routeStageRow.component"
import { OperationSummary } from "@/feature/rawMaterialTransformation/component/operationSummary.component"
import { SectionHeading } from "@/feature/rawMaterialTransformation/component/transformationGeneralSection.component"
import { routeStagesOf, sameStages, stageInsertIndex } from "@/feature/rawMaterialTransformation/util/transformationOperation"
import { transformationFieldError } from "@/feature/rawMaterialTransformation/util/transformationFieldError"
import { operationBoardTotal, operationStagePreview, templateHourlyCost } from "@/feature/rawMaterialTransformation/util/operationStagePreview"
import { usePermission } from "@/shared/auth/usePermission"
import { Button } from "@/shared/component/button.component"
import { Card } from "@/shared/component/card.component"
import { FormField } from "@/shared/component/formField.component"
import { Select } from "@/shared/component/select.component"
import { numberLocale } from "@/shared/format/number"

type Props = {
    control: Control<TransformationFormValues>
    register: UseFormRegister<TransformationFormValues>
    setValue: UseFormSetValue<TransformationFormValues>
    errors: FieldErrors<TransformationFormValues>
    productRoute: ProductRouteState
    // Al editar: las etapas del costo guardado (para avisar si la ruta guardada del producto tiene otras).
    savedStages?: RouteStageValues[]
    preview: { snapshot?: OperationSnapshot; isCalculating: boolean; error: string | null; replacedRoutes: number }
}

const NOTICE = "mb-4 break-words rounded-control border p-3 text-sm text-ink-900"

// Ruta de producción del producto, dentro de Transformación de MP (2026-12-29): una ruta por producto, editable aquí y
// guardada junto con el costo. Cada etapa elige su línea; una etapa puede repetirse con otra línea (p. ej. dos Recortes).
export function TransformationRouteSection({ control, register, setValue, errors, productRoute, savedStages, preview }: Readonly<Props>) {
    const { t, i18n } = useTranslation()
    const { hasPermission } = usePermission()
    const queryClient = useQueryClient()
    const { fields, insert, remove } = useFieldArray({ control, name: "stages" })
    const stages = useWatch({ control, name: "stages" }) ?? []
    const processedCode = (useWatch({ control, name: "processedCode" }) ?? "").trim()
    const sourceCode = (useWatch({ control, name: "unprocessedCode" }) ?? "").trim()
    const targetState = useWatch({ control, name: "targetState" })
    const route = useWatch({ control, name: "route" })
    const yieldPercentage = useWatch({ control, name: "yieldPercentage" })
    const { options, route: savedRoute, ready } = productRoute
    const templates = options.data?.templates ?? []
    const rate = options.data?.rate
    const sku = processedCode.toUpperCase()
    const capacities = useQuery({ queryKey: ["lineCapacities", "sku", sku], queryFn: () => getLineCapacitiesForSkuAPI(sku), enabled: sku !== "", retry: false })
    const number = (value: number, decimals: number) => value.toLocaleString(numberLocale(i18n.language), { maximumFractionDigits: decimals })
    const full = fields.length >= MAX_ROUTE_STAGES
    const stagesError = (errors.stages as { root?: FieldError } | undefined)?.root ?? (errors.stages as FieldError | undefined)
    const stageErrorText = stagesError?.message ? transformationFieldError(t, stagesError) : undefined
    // Σ de referencia con los rendimientos del catálogo; el costo exacto viene de la vista previa del servidor.
    const total = operationBoardTotal(stages.map(row => {
        const template = templates.find(item => item.id === row?.templateId)
        const capacity = capacities.data?.find(item => item.isActive && item.template.id === row?.templateId)
        return operationStagePreview(capacity?.capacityLbPerHour, capacity ? 100 : undefined, template ? templateHourlyCost(template) : undefined, rate?.gtqPerUsd)
    }))
    const savedRouteStages = savedRoute ? routeStagesOf(savedRoute) : null
    const routeDiffers = !!savedStages?.length && !!savedRouteStages && !sameStages(savedRouteStages, savedStages) && !sameStages(savedRouteStages, stages as RouteStageValues[])
    const addStage = (stage: RouteStageValues["stage"]) => {
        const index = stageInsertIndex(stages, stage)
        insert(index, { stage, templateId: Number.NaN }, { shouldFocus: false })
        // La etapa nueva recibe el foco en su línea.
        setTimeout(() => document.getElementById(`route-stage-template-${index}`)?.focus(), 0)
    }
    const refreshCosts = () => { void queryClient.invalidateQueries({ queryKey: ["routeOutputPreview"] }) }

    return <Card>
        <SectionHeading icon={<Workflow size={20} />} title={t("transformationOperation.route.title")} hint={t("transformationOperation.route.hint")}
            aside={hasPermission("transformationSettings:view") ? <Link to={EXCHANGE_RATE_PATH} target="_blank" rel="noreferrer" className="py-2 text-sm font-medium underline">{t("transformationOperation.rateTitle")}</Link> : undefined} />
        {!processedCode ? <p className="text-sm text-ink-600">{t("transformationOperation.route.chooseOutputFirst")}</p> : <>
            {options.isError && <p role="alert" className="mb-4 text-sm text-danger">{t("common.loadError")}</p>}
            {!ready && !options.isError && <p role="status" className="mb-4 text-sm text-ink-600">{t("transformationOperation.route.searching")}</p>}
            {options.data && !rate && <p role="alert" className={`${NOTICE} border-danger`}>{t("transformationOperation.missingRate")}</p>}
            {ready && !savedRoute && <p role="status" className={`${NOTICE} border-info-border bg-info-bg`}>{t("transformationOperation.route.newRoute")}</p>}
            {ready && route && sourceCode && route.sourceCode.toLowerCase() !== sourceCode.toLowerCase()
                && <p role="status" className={`${NOTICE} border-warning-border bg-warning-bg`}>{t("transformationOperation.route.otherSource", { from: route.sourceCode, to: sourceCode })}</p>}
            {preview.replacedRoutes > 0 && <p role="status" className={`${NOTICE} border-warning-border bg-warning-bg`}>{t("transformationOperation.route.replacedRoutes", { count: preview.replacedRoutes })}</p>}
            {routeDiffers && savedRouteStages && <div role="status" className={`${NOTICE} border-info-border bg-info-bg`}>
                <p>{t("transformationOperation.route.routeDiffers")}</p>
                <Button variant="secondary" className="mt-2" onClick={() => setValue("stages", savedRouteStages, { shouldDirty: true, shouldValidate: true })}>{t("transformationOperation.route.useRouteStages")}</Button>
            </div>}
            {ready && <>
                <div className="grid gap-x-6 md:grid-cols-2">
                    <FormField label={t("transformationOperation.targetState")} htmlFor="targetState" required error={errors.targetState ? t("transformationOperation.route.stateRequired") : undefined}>
                        <Select id="targetState" hasError={!!errors.targetState} {...register("targetState")}>
                            <option value="">{t("common.selectPlaceholder")}</option>
                            {PRODUCT_STATES.map(state => <option key={state} value={state}>{t(`transformationOperation.states.${state}`)}</option>)}
                        </Select>
                    </FormField>
                </div>
                <div className="space-y-4">
                    {fields.map((field, index) => <RouteStageRow key={field.id} index={index} row={stages[index] ?? field} templates={templates} capacities={capacities} sku={sku}
                        targetState={targetState || undefined} recoveryPercentage={typeof yieldPercentage === "number" ? yieldPercentage : undefined} rate={rate}
                        error={errors.stages?.[index]?.templateId ? t("transformationOperation.route.lineRequired") : undefined}
                        onTemplate={templateId => setValue(`stages.${index}.templateId`, templateId, { shouldDirty: true, shouldValidate: true })}
                        onRemove={() => remove(index)} onCapacitySaved={refreshCosts}
                        onRefreshTemplates={() => { void options.refetch() }} isRefreshingTemplates={options.isFetching} />)}
                </div>
                {stageErrorText && <p role="alert" className="mt-3 text-sm text-danger">{stageErrorText}</p>}
                {/* Botones de etapa debajo de la última etapa; la nueva queda en su lugar dentro del orden de etapas. */}
                <div className="mt-4 flex flex-wrap gap-2">
                    {OPERATION_STAGES.map(stage => <Button key={stage} variant="secondary" disabled={full} onClick={() => addStage(stage)}>{t("transformationOperation.addStage", { stage: t(`transformationOperation.stages.${stage}`) })}</Button>)}
                </div>
                <p className="mt-2 text-xs text-ink-600">{full ? t("transformationOperation.route.maxStages", { count: MAX_ROUTE_STAGES }) : t("transformationOperation.route.repeatHint")}</p>
                {total && <p className="mt-3 text-sm font-medium tabular-nums text-ink-900">{t("transformationOperation.route.referenceTotal", { gtq: number(total.costGtqPerPound, 4) })}
                    {total.costUsdPerPound !== null ? ` ≈ USD ${number(total.costUsdPerPound, 6)}` : ""}</p>}
            </>}
        </>}
        <div className="mt-5 space-y-4">
            {preview.isCalculating && <p role="status" className="text-sm text-ink-600">{t("transformationOperation.calculating")}</p>}
            {preview.error && <p role="alert" className="break-words text-sm text-danger">{preview.error}</p>}
            {preview.snapshot && !preview.isCalculating && <OperationSummary snapshot={preview.snapshot} />}
        </div>
    </Card>
}
