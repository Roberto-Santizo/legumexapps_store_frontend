import { useTranslation } from "react-i18next"
import { StageCapacityInlineEditor } from "@/feature/rawMaterialTransformation/component/stageCapacityInlineEditor.component"
import { TemplateCatalogActions } from "@/feature/rawMaterialTransformation/component/templateCatalogActions.component"
import type { LineCapacity, OperationRate, OperationTemplate, ProductStateValue } from "@/feature/rawMaterialTransformation/schema/transformationOperation.schema"
import type { RouteStageValues } from "@/feature/rawMaterialTransformation/schema/rawMaterialTransformation.schema"
import { operationStagePreview, templateHourlyCost } from "@/feature/rawMaterialTransformation/util/operationStagePreview"
import { Button } from "@/shared/component/button.component"
import { FormField } from "@/shared/component/formField.component"
import { SearchableSelect } from "@/shared/component/searchableSelect.component"
import { numberLocale } from "@/shared/format/number"

// Energía no trabaja por turno: no se muestra el turno técnico de su línea.
const templateLabel = (template: OperationTemplate) => [template.code, template.displayName, template.resourceType === "energy" ? null : template.shift].filter(Boolean).join(" · ")

type Props = {
    index: number
    row: Partial<RouteStageValues> & Pick<RouteStageValues, "stage">
    templates: OperationTemplate[]
    // Rendimientos de las líneas con el SKU de salida (catálogo "Rendimientos por línea").
    capacities: { data?: LineCapacity[]; isLoading: boolean; isError: boolean }
    sku: string
    targetState?: ProductStateValue
    recoveryPercentage?: number
    rate?: OperationRate | null
    error?: string
    onTemplate: (templateId: number) => void
    onRemove: () => void
    onCapacitySaved: () => void
    onRefreshTemplates: () => void
    isRefreshingTemplates: boolean
}

// Una etapa de la ruta del producto: qué línea (plantilla) la hace y sus lb/h con el SKU de salida, que se capturan aquí
// mismo si faltan. El costo de cada etapa es solo una referencia: el definitivo lo calcula el servidor en la vista previa.
export function RouteStageRow({ index, row, templates, capacities, sku, targetState, recoveryPercentage, rate, error, onTemplate, onRemove, onCapacitySaved, onRefreshTemplates, isRefreshingTemplates }: Readonly<Props>) {
    const { t, i18n } = useTranslation()
    const templateId = typeof row.templateId === "number" && Number.isFinite(row.templateId) ? row.templateId : undefined
    const template = templates.find(item => item.id === templateId)
    const capacity = capacities.data?.find(item => item.isActive && item.template.id === templateId)
    const stageName = t(`transformationOperation.stages.${row.stage}`)
    const number = (value: number, decimals: number) => value.toLocaleString(numberLocale(i18n.language), { maximumFractionDigits: decimals })
    const money = (value: number) => value.toLocaleString(numberLocale(i18n.language), { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    // Las lb/h se miden en libras del SKU de salida: la conversión de cada etapa es 100 % (2026-12-14).
    const preview = operationStagePreview(capacity?.capacityLbPerHour, capacity ? 100 : undefined, template ? templateHourlyCost(template) : undefined, rate?.gtqPerUsd)
    return <div id={`route-stage-${index}`} className="rounded-control border border-line bg-canvas p-4">
        <div className="mb-3 flex items-center justify-between gap-3">
            <strong className="text-ink-900">{stageName}</strong>
            <Button variant="secondary" aria-label={t("transformationOperation.removeLineNamed", { line: template ? `${stageName} · ${template.code}` : stageName })} onClick={onRemove}>{t("transformationOperation.removeStage")}</Button>
        </div>
        <div className="grid gap-x-4 sm:grid-cols-2">
            <FormField label={t("transformationOperation.route.line")} htmlFor={`route-stage-template-${index}`} required error={error}>
                <SearchableSelect inputId={`route-stage-template-${index}`} aria-label={`${t("transformationOperation.route.line")} · ${stageName}`}
                    placeholder={t("transformationOperation.templateSearch")} hasError={!!error} isClearable
                    options={[
                        ...(templateId !== undefined && !template ? [{ value: templateId, label: t("transformationOperation.unavailableTemplate", { id: templateId }) }] : []),
                        ...templates.map(item => ({ value: item.id, label: templateLabel(item) })),
                    ]}
                    value={templateId !== undefined ? { value: templateId, label: template ? templateLabel(template) : t("transformationOperation.unavailableTemplate", { id: templateId }) } : null}
                    onChange={option => onTemplate(option ? option.value : Number.NaN)}
                    noOptionsMessage={() => t("transformationOperation.templateNotFound")} />
                <TemplateCatalogActions onRefresh={onRefreshTemplates} isRefreshing={isRefreshingTemplates} />
            </FormField>
            <div id={`route-stage-capacity-${index}`} className="mb-5 min-w-0">
                <span className="mb-1.5 block text-sm font-medium text-ink-900">{t("transformationOperation.capacity")}</span>
                {templateId === undefined ? <p className="text-sm text-ink-600">{t("transformationOperation.route.chooseLineFirst")}</p>
                    : capacities.isLoading || capacities.isError ? <p className="text-sm text-ink-600">{t(capacities.isError ? "common.loadError" : "common.loading")}</p>
                    : <StageCapacityInlineEditor key={`${sku}:${templateId}:${capacity?.id ?? "new"}:${capacity?.revision ?? 0}`} skuCode={sku} templateId={templateId} capacity={capacity}
                        onSaved={onCapacitySaved} manHours={{ targetState, recoveryPercentage, hourlyCostGtq: template ? templateHourlyCost(template) : undefined }} />}
            </div>
        </div>
        {template && <p className="text-sm text-ink-600">{template.lineName} · {template.shift} · {template.resourceType && template.resourceType !== "labor"
            ? t("transformationOperation.noStaff") : template.includedPositions !== undefined ? t("transformationOperation.staffCount", { count: template.includedPositions }) : t("transformationOperation.revision", { value: template.revision })}</p>}
        <p className="mt-2 rounded-control bg-surface px-3 py-2 text-sm tabular-nums text-ink-900">{preview && template && capacity
            ? t("transformationOperation.route.stageCost", { hourly: money(templateHourlyCost(template)), capacity: number(capacity.capacityLbPerHour, 2), gtq: number(preview.costGtqPerPound, 4) })
                + (preview.costUsdPerPound !== null ? ` ≈ USD ${number(preview.costUsdPerPound, 6)}` : "")
            : t("transformationOperation.route.stageCostPending")}</p>
    </div>
}
