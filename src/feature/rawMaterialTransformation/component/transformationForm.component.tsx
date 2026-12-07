import { MissingFieldsNotice } from "@/shared/component/missingFieldsNotice.component"
import { useUnsavedChangesWarning } from "@/shared/hook/useUnsavedChangesWarning"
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
    toTransformationPayload,
    transformationFormSchema,
} from "@/feature/rawMaterialTransformation/schema/rawMaterialTransformation.schema"
import type { TransformationCostCategory, TransformationFormValues } from "@/feature/rawMaterialTransformation/schema/rawMaterialTransformation.schema"
import { TransformationGeneralSection } from "@/feature/rawMaterialTransformation/component/transformationGeneralSection.component"
import { TransformationCostNotices } from "@/feature/rawMaterialTransformation/component/transformationCostNotices.component"
import { TransformationCostSection } from "@/feature/rawMaterialTransformation/component/transformationCostSection.component"
import { TransformationSummary } from "@/feature/rawMaterialTransformation/component/transformationSummary.component"
import { useTransformationPreview } from "@/feature/rawMaterialTransformation/hook/useTransformationPreview"
import { TransformationOperationSection } from "@/feature/rawMaterialTransformation/component/transformationOperationSection.component"
import type { OperationSnapshot } from "@/feature/rawMaterialTransformation/schema/transformationOperation.schema"
import { buttonClassName } from "@/shared/utils/buttonClassName"
import { formatUsdPerPound } from "@/feature/rawMaterialTransformation/constant/rawMaterialTransformation.constant"

const CATEGORY_ICONS = {
    packaging: Package,
    other: Zap,
}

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
}

export function TransformationForm({ defaultValues, submitLabel, isSubmitting, onSubmit, cancelTo, currentSourceId, currentTransformationId, savedSnapshot }: Readonly<Props>) {
    const { t } = useTranslation()
    const {
        control,
        register,
        setValue,
        getValues,
        handleSubmit,
        formState,
    } = useForm<TransformationFormValues>({ resolver: zodResolver(transformationFormSchema), defaultValues })
    const { errors } = formState
    const changed = hasDirtyFields(formState.dirtyFields)
    useUnsavedChangesWarning(changed && !isSubmitting && !formState.isSubmitting && !formState.isSubmitSuccessful)
    const { fields, append, remove, replace } = useFieldArray({ control, name: "costs" })
    const operation = useWatch({ control, name: "operation" })
    const preview = useTransformationPreview(control)
    const costs = useWatch({ control, name: "costs" })
    // Energía que ya trae la ruta (plantillas de Equipo, p. ej. el túnel): capturarla en "Otros" la cobraría dos veces.
    const includedEnergy = (preview.result?.operationSnapshot?.stages ?? []).reduce((sum, stage) => ({
        usd: sum.usd + (stage.energyCostUsdPerProcessedPound ?? 0), gtq: sum.gtq + (stage.energyCostGtqPerPound ?? 0) }), { usd: 0, gtq: 0 })

    const rowsByCategory = useMemo(() => {
        const grouped: Record<TransformationCostCategory, { key: string; index: number }[]> = { direct_labor: [], packaging: [], other: [] }
        fields.forEach((field, index) => grouped[field.category].push({ key: field.id, index }))
        return grouped
    }, [fields])

    const subtotals: Record<TransformationCostCategory, number | undefined> = {
        direct_labor: preview.result?.directLaborCostUsd,
        packaging: preview.result?.packagingCostUsd,
        other: preview.result?.otherCostUsd,
    }

    const addConcept = (category: TransformationCostCategory) => {
        append({ category, conceptName: "", amount: 0, costBasis: "per_processed_pound", poundsPerUnit: null }, { shouldFocus: true })
    }

    const previewPending = !operation || !preview.result || preview.isCalculating || !!preview.error
    const reasons = [
        !operation ? t("rawMaterialTransformation.missingRoute") : "",
        preview.isCalculating ? t("rawMaterialTransformation.waitForCalculation") : "",
        preview.error ? t("rawMaterialTransformation.previewFailed") : "",
        operation && !preview.result && !preview.isCalculating && !preview.error ? t("rawMaterialTransformation.completePreview") : "",
    ].filter(Boolean)
    const submit = handleSubmit((values) => { if (!previewPending) return onSubmit(toTransformationPayload(values)) })
    const stickyAmount = (value: number | undefined) => !operation || preview.isCalculating || preview.error || value === undefined ? "—" : formatUsdPerPound(value, 6)

    return (
        <form onSubmit={event => { void submit(event).catch(() => {}) }} noValidate className="space-y-6">
            <div role="status" className="sticky top-[var(--admin-header-height,77px)] z-20 min-w-0 rounded-control border border-line bg-surface p-3 shadow-panel flex flex-wrap items-center gap-x-4 gap-y-1 text-sm tabular-nums text-ink-900">
                <strong>{preview.isCalculating ? t("rawMaterialTransformation.calculatingCost") : t("rawMaterialTransformation.stickyCost", { cost: stickyAmount(preview.result?.processedCostUsd) })}</strong>
                {!preview.isCalculating && <span>{t("rawMaterialTransformation.stickySubtotals", { raw: stickyAmount(preview.result?.rawMaterialCostUsd), labor: stickyAmount(preview.result?.directLaborCostUsd), other: stickyAmount(preview.result?.otherCostUsd) })}</span>}
            </div>
            <TransformationGeneralSection control={control} register={register} setValue={setValue} errors={errors} currentSourceId={currentSourceId} currentTransformationId={currentTransformationId} />
            <TransformationOperationSection control={control} setValue={setValue} getValues={getValues}
                clearManualLabor={() => replace(getValues("costs").filter(cost => cost.category !== "direct_labor"))}
                snapshot={preview.result?.operationSnapshot} savedSnapshot={savedSnapshot} isCalculating={preview.isCalculating}
                error={preview.error instanceof Error ? preview.error.message : preview.error ? t("common.loadError") : null} />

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
                        lineUsd={(index) => preview.result?.lines[index]?.costUsdPerProcessedPound}
                        canAdd={fields.length < MAX_TRANSFORMATION_COST_LINES}
                        onAdd={() => addConcept(category)}
                        onRemove={remove}
                        notice={<TransformationCostNotices category={category} costs={costs} includedEnergy={includedEnergy} />}
                    />
                )
            })}

            <TransformationSummary
                totals={preview.result}
                isCalculating={preview.isCalculating}
                isComplete={preview.isComplete}
                hasError={!!preview.error}
            />

            <MissingFieldsNotice errors={errors} labels={Object.fromEntries(["unprocessedCode", "unprocessedName", "processedCode", "processedName", "processedNameEn", "ingredientType", "inputQuantityPounds", "inputCostPerPound", "freightPerPound", "yieldPercentage", "costs", "operation"].map(key => [key, t(`rawMaterialTransformation.form.${key}`)]))}
                reasons={reasons} show={(formState.isSubmitted && (Object.keys(errors).length > 0 || reasons.length > 0)) || (changed && reasons.length > 0)} />
            <div className="flex flex-col-reverse gap-3 border-t border-line pt-6 sm:flex-row sm:items-center sm:justify-end">
                <Link to={cancelTo} className={buttonClassName("secondary")}>
                    {t("common.cancel")}
                </Link>
                <button type="submit" disabled={isSubmitting || previewPending} aria-busy={isSubmitting} className={buttonClassName("primary", "sm:min-w-48")}>
                    {isSubmitting && <LoaderCircle size={16} className="animate-spin" aria-hidden="true" />}
                    {isSubmitting ? t("rawMaterialTransformation.form.processing") : submitLabel}
                </button>
            </div>
        </form>
    )
}
