import { MissingFieldsNotice } from "@/shared/component/missingFieldsNotice.component"
import { useUnsavedChangesWarning } from "@/shared/hook/useUnsavedChangesWarning"
import { useConfirm } from "@/shared/hook/useConfirm"
import { hasDirtyFields } from "@/shared/form/hasDirtyFields"
import { useMemo } from "react"
import { useFieldArray, useForm, useWatch } from "react-hook-form"
import type { DefaultValues } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { Link } from "react-router-dom"
import { useTranslation } from "react-i18next"
import { LoaderCircle, Package, Zap } from "lucide-react"
import {
    MAX_TRANSFORMATION_COST_LINES,
    ADDITIONAL_COST_CATEGORIES,
    transformationFormSchema,
} from "@/feature/rawMaterialTransformation/schema/rawMaterialTransformation.schema"
import type { TransformationCostCategory, TransformationFormValues } from "@/feature/rawMaterialTransformation/schema/rawMaterialTransformation.schema"
import { TransformationGeneralSection } from "@/feature/rawMaterialTransformation/component/transformationGeneralSection.component"
import { TransformationCostNotices } from "@/feature/rawMaterialTransformation/component/transformationCostNotices.component"
import { TransformationCostSection } from "@/feature/rawMaterialTransformation/component/transformationCostSection.component"
import { TransformationSummary } from "@/feature/rawMaterialTransformation/component/transformationSummary.component"
import { TransformationRouteSection } from "@/feature/rawMaterialTransformation/component/transformationRouteSection.component"
import { useRouteOutputPreview } from "@/feature/rawMaterialTransformation/hook/useRouteOutputPreview"
import { useProductRoute } from "@/feature/rawMaterialTransformation/hook/useProductRoute"
import type { OperationSnapshot } from "@/feature/rawMaterialTransformation/schema/transformationOperation.schema"
import { routeStagesOf } from "@/feature/rawMaterialTransformation/util/transformationOperation"
import { usePermission } from "@/shared/auth/usePermission"
import { buttonClassName } from "@/shared/utils/buttonClassName"
import { formatUsdPerPound } from "@/feature/rawMaterialTransformation/constant/rawMaterialTransformation.constant"

const CATEGORY_ICONS = {
    packaging: Package,
    other: Zap,
}
const FIELD_LABELS = ["unprocessedCode", "unprocessedName", "processedCode", "processedName", "processedNameEn", "ingredientType", "inputCostPerPound", "freightPerPound", "yieldPercentage", "costs"] as const

type Props = {
    defaultValues: DefaultValues<TransformationFormValues>
    submitLabel: string
    isSubmitting: boolean
    onSubmit: (values: TransformationFormValues) => void | Promise<unknown>
    // Adónde vuelve "Cancelar".
    cancelTo: string
    currentSourceId?: number
    currentTransformationId?: number
    savedSnapshot?: OperationSnapshot | null
    // Registro anterior con mano de obra capturada a mano: al guardar la reemplaza la de la ruta.
    hadManualLabor?: boolean
}

// Transformación de MP = ruta + costo en un solo paso (2026-12-29): origen y salida, la ruta del producto (etapas y
// líneas, editable aquí), flete y costos adicionales; un solo Guardar crea o actualiza la ruta y la MP procesada juntas.
export function TransformationForm({ defaultValues, submitLabel, isSubmitting, onSubmit, cancelTo, currentSourceId, currentTransformationId, savedSnapshot, hadManualLabor = false }: Readonly<Props>) {
    const { t } = useTranslation()
    const confirm = useConfirm()
    const { hasPermission } = usePermission()
    const {
        control,
        register,
        setValue,
        handleSubmit,
        formState,
    } = useForm<TransformationFormValues>({ resolver: zodResolver(transformationFormSchema), defaultValues })
    const { errors } = formState
    const changed = hasDirtyFields(formState.dirtyFields)
    useUnsavedChangesWarning(changed && !isSubmitting && !formState.isSubmitting && !formState.isSubmitSuccessful)
    const { fields, append, remove } = useFieldArray({ control, name: "costs" })
    const editing = currentTransformationId != null
    const savedStages = useMemo(() => savedSnapshot ? routeStagesOf(savedSnapshot) : [], [savedSnapshot])
    const productRoute = useProductRoute(control, setValue, { keepStages: editing && savedStages.length > 0, preferredRouteId: savedSnapshot?.configuration.id })
    const preview = useRouteOutputPreview(control, productRoute.ready)
    const result = preview.result
    const calculation = result?.calculation
    const costs = useWatch({ control, name: "costs" })
    const route = useWatch({ control, name: "route" })
    const processedCode = useWatch({ control, name: "processedCode" }) ?? ""
    // Energía que ya trae la ruta (plantillas de Equipo, p. ej. el túnel): capturarla en "Otros" la cobraría dos veces.
    const includedEnergy = (calculation?.operationSnapshot?.stages ?? []).reduce((sum, stage) => ({
        usd: sum.usd + (stage.energyCostUsdPerProcessedPound ?? 0), gtq: sum.gtq + (stage.energyCostGtqPerPound ?? 0) }), { usd: 0, gtq: 0 })

    const rowsByCategory = useMemo(() => {
        const grouped: Record<TransformationCostCategory, { key: string; index: number }[]> = { direct_labor: [], packaging: [], other: [] }
        fields.forEach((field, index) => grouped[field.category].push({ key: field.id, index }))
        return grouped
    }, [fields])

    const subtotals: Record<TransformationCostCategory, number | undefined> = {
        direct_labor: calculation?.directLaborCostUsd,
        packaging: calculation?.packagingCostUsd,
        other: calculation?.otherCostUsd,
    }

    const addConcept = (category: TransformationCostCategory) => {
        append({ category, conceptName: "", amount: 0, costBasis: "per_processed_pound", poundsPerUnit: null }, { shouldFocus: true })
    }

    // Guardar crea o actualiza también la ruta: además de Transformación hace falta el permiso de Rutas (crear o editar).
    const canSave = hasPermission(route ? "transformationSettings:edit" : "transformationSettings:create")
        && hasPermission("rawMaterialTransformations:create") && hasPermission("rawMaterialTransformations:edit")
    // Al crear, una salida que ya tiene transformación se abre para editarla (no se crea otra).
    const existingTransformation = !editing ? result?.existingTransformation ?? null : null
    const previewPending = !productRoute.ready || !result || preview.isCalculating || !!preview.error
    const errorText = preview.error instanceof Error ? preview.error.message : preview.error ? t("common.loadError") : null
    const reasons = [
        !canSave ? t("transformationOperation.route.permission") : "",
        existingTransformation ? t("transformationOperation.route.existingTransformation", { code: processedCode }) : "",
        preview.isCalculating ? t("rawMaterialTransformation.waitForCalculation") : "",
        preview.error ? t("rawMaterialTransformation.previewFailed") : "",
        !preview.isComplete ? t("rawMaterialTransformation.completePreview") : "",
    ].filter(Boolean)
    const blocked = previewPending || !!existingTransformation || !canSave
    const submit = handleSubmit(async (values) => {
        if (blocked) return
        if (result.replacedRoutes > 0 && !await confirm({ title: t("common.confirmTitle"), message: t("transformationOperation.route.replacedRoutes", { count: result.replacedRoutes }) })) return
        return onSubmit(values)
    })
    const stickyAmount = (value: number | undefined) => preview.isCalculating || preview.error || value === undefined ? "—" : formatUsdPerPound(value, 6)

    return (
        <form onSubmit={event => { void submit(event).catch(() => {}) }} noValidate className="space-y-6">
            <div role="status" className="sticky top-[var(--admin-header-height,77px)] z-20 min-w-0 rounded-control border border-line bg-surface p-3 shadow-panel flex flex-wrap items-center gap-x-4 gap-y-1 text-sm tabular-nums text-ink-900">
                <strong>{preview.isCalculating ? t("rawMaterialTransformation.calculatingCost") : t("rawMaterialTransformation.stickyCost", { cost: stickyAmount(calculation?.processedCostUsd) })}</strong>
                {!preview.isCalculating && <span>{t("rawMaterialTransformation.stickySubtotals", { raw: stickyAmount(calculation?.rawMaterialCostUsd), labor: stickyAmount(calculation?.directLaborCostUsd), other: stickyAmount(calculation?.otherCostUsd) })}</span>}
                {!preview.isCalculating && calculation && result.previousCatalogCostPerPound !== null
                    && <span>{t("transformationOperation.output.change", { from: formatUsdPerPound(result.previousCatalogCostPerPound, 4), to: formatUsdPerPound(calculation.catalogCostPerPound, 4) })}</span>}
            </div>
            <TransformationGeneralSection control={control} register={register} setValue={setValue} errors={errors} currentSourceId={currentSourceId} currentTransformationId={currentTransformationId} />
            {existingTransformation && <div role="alert" className="break-words rounded-control border border-warning-border bg-warning-bg p-3 text-sm text-ink-900">
                <p>{t("transformationOperation.route.existingTransformation", { code: processedCode })}</p>
                <Link to={`/admin/raw-material-transformations/${existingTransformation.id}/edit`} className="mt-1 inline-block py-2 font-medium underline">{t("transformationOperation.route.openExisting", { code: processedCode })}</Link>
            </div>}
            {hadManualLabor && <p role="status" className="rounded-control border border-info-border bg-info-bg p-3 text-sm text-ink-900">{t("transformationOperation.legacyLaborNotice")}</p>}
            <TransformationRouteSection control={control} register={register} setValue={setValue} errors={errors} productRoute={productRoute} savedStages={editing ? savedStages : undefined}
                preview={{ snapshot: calculation?.operationSnapshot, isCalculating: preview.isCalculating, error: errorText, replacedRoutes: result?.replacedRoutes ?? 0 }} />

            {ADDITIONAL_COST_CATEGORIES.map((category) => {
                const Icon = CATEGORY_ICONS[category]
                return (
                    <TransformationCostSection
                        key={category}
                        category={category}
                        icon={<Icon size={20} />}
                        rows={rowsByCategory[category]}
                        control={control}
                        register={register}
                        errors={errors}
                        subtotalUsd={subtotals[category]}
                        lineUsd={(index) => calculation?.lines[index]?.costUsdPerProcessedPound}
                        canAdd={fields.length < MAX_TRANSFORMATION_COST_LINES}
                        onAdd={() => addConcept(category)}
                        onRemove={remove}
                        notice={<TransformationCostNotices category={category} costs={costs} includedEnergy={includedEnergy} />}
                    />
                )
            })}

            <TransformationSummary
                totals={calculation}
                isCalculating={preview.isCalculating}
                isComplete={preview.isComplete}
                hasError={!!preview.error}
            />

            <MissingFieldsNotice errors={errors} labels={{ ...Object.fromEntries(FIELD_LABELS.map(key => [key, t(`rawMaterialTransformation.form.${key}`)])),
                stages: t("rawMaterialTransformation.form.operation"), targetState: t("transformationOperation.targetState") }}
                reasons={reasons} show={(formState.isSubmitted && (Object.keys(errors).length > 0 || reasons.length > 0)) || (changed && reasons.length > 0)} />
            <div className="flex flex-col-reverse gap-3 border-t border-line pt-6 sm:flex-row sm:items-center sm:justify-end">
                <Link to={cancelTo} className={buttonClassName("secondary")}>
                    {t("common.cancel")}
                </Link>
                <button type="submit" disabled={isSubmitting || blocked} aria-busy={isSubmitting} className={buttonClassName("primary", "sm:min-w-48")}>
                    {isSubmitting && <LoaderCircle size={16} className="animate-spin" aria-hidden="true" />}
                    {isSubmitting ? t("rawMaterialTransformation.form.processing") : submitLabel}
                </button>
            </div>
        </form>
    )
}
