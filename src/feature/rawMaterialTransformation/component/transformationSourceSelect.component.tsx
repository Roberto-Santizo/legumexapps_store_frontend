import { useEffect, useState } from "react"
import { useQuery } from "@tanstack/react-query"
import { useTranslation } from "react-i18next"
import { Link } from "react-router-dom"
import { Lock } from "lucide-react"
import type { UseFormSetValue } from "react-hook-form"
import { getUnprocessedRawMaterialAPI } from "@/feature/rawMaterialTransformation/api/unprocessedRawMaterial.api"
import type { UnprocessedRawMaterial } from "@/feature/rawMaterialTransformation/schema/unprocessedRawMaterial.schema"
import type { TransformationFormValues } from "@/feature/rawMaterialTransformation/schema/rawMaterialTransformation.schema"
import { UNPROCESSED_RAW_MATERIALS_PATH } from "@/feature/rawMaterialTransformation/constant/unprocessedRawMaterial.constant"
import { usePermission } from "@/shared/auth/usePermission"
import { SearchableSelect } from "@/shared/component/searchableSelect.component"
import { formatDateTime } from "@/shared/format/date"
import { formatSourceCost } from "@/feature/rawMaterialTransformation/util/formatSourceCost"
import { useUnprocessedRawMaterialSearch } from "@/feature/rawMaterialTransformation/hook/useUnprocessedRawMaterialSearch"
import { numberLocale } from "@/shared/format/number"

type Props = {
    setValue: UseFormSetValue<TransformationFormValues>
    // Código guardado (edición) o vacío (creación).
    initialCode?: string
    // En edición, el origen actual cuenta como propio y no como "otra" transformación.
    currentSourceId?: number
    hasError?: boolean
}

// Busca en el catálogo de materias primas de origen por código o nombre. Al elegir, llena código,
// nombre y costo del formulario; el costo se muestra solo lectura porque se edita en el catálogo
// (cambiarlo afecta a todas las transformaciones de ese origen).
export function TransformationSourceSelect({ setValue, initialCode, currentSourceId, hasError = false }: Readonly<Props>) {
    const { t, i18n } = useTranslation()
    const { hasPermission } = usePermission()
    const { input, setInput, search, results, rows, options } = useUnprocessedRawMaterialSearch()
    const [selected, setSelected] = useState<UnprocessedRawMaterial | null>(null)
    // En edición se carga el origen guardado para mostrar su costo y fecha vigentes.
    const current = useQuery({
        queryKey: ["unprocessedRawMaterials", "detail", currentSourceId],
        queryFn: () => getUnprocessedRawMaterialAPI(currentSourceId!),
        enabled: currentSourceId != null,
        retry: false,
    })
    const currentSource = current.data?.data
    const source = selected ?? (currentSource && currentSource.code.toLowerCase() === initialCode?.toLowerCase() ? currentSource : null)

    // El costo y la recuperación guardados pueden haber cambiado en el catálogo: el formulario usa siempre los vigentes.
    useEffect(() => {
        if (selected || !source) return
        setValue("inputCostPerPound", source.costPerPound, { shouldValidate: true })
        setValue("yieldPercentage", source.yieldPercentage ?? Number.NaN, { shouldValidate: true })
    }, [selected, source, setValue])

    const value = source ? { value: source.id, label: `${source.code} · ${source.displayName}` } : null

    const select = (id: number | undefined) => {
        const row = rows.find(candidate => candidate.id === id)
        if (!row) return
        setSelected(row)
        setValue("unprocessedCode", row.code, { shouldDirty: true, shouldValidate: true })
        setValue("unprocessedName", row.displayName, { shouldDirty: true, shouldValidate: true })
        setValue("inputCostPerPound", row.costPerPound, { shouldDirty: true, shouldValidate: true })
        setValue("yieldPercentage", row.yieldPercentage ?? Number.NaN, { shouldDirty: true, shouldValidate: true })
    }

    const others = source ? source.transformationCount - (source.id === currentSourceId ? 1 : 0) : 0

    return (
        <div className="space-y-3">
            <SearchableSelect
                inputId="unprocessedCode"
                aria-label={t("rawMaterialTransformation.form.sourceSearch")}
                placeholder={t("rawMaterialTransformation.form.sourceSearch")}
                options={options}
                value={value}
                inputValue={input}
                onInputChange={(next, meta) => { if (meta.action === "input-change") setInput(next) }}
                onChange={option => select(option?.value)}
                filterOption={null}
                isLoading={results.isFetching}
                noOptionsMessage={() => t(search ? "rawMaterialTransformation.form.sourceNotFound" : "rawMaterialTransformation.form.sourceEmpty")}
                hasError={hasError}
            />
            {results.isError && <p role="alert" className="text-sm text-danger">{t("common.loadError")}</p>}
            {source && (
                <div className="rounded-control border border-line bg-canvas p-4" data-testid="source-cost">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                            <p className="text-xs font-medium uppercase tracking-wide text-ink-600">{t("rawMaterialTransformation.form.inputCostPerPound")}</p>
                            <p className="mt-1 flex items-center gap-2 text-lg font-semibold text-ink-900">
                                <Lock size={14} className="text-ink-600" aria-hidden="true" />
                                <output aria-readonly="true">{formatSourceCost(source.costPerPound, i18n.language)}</output>
                            </p>
                            <p className="mt-1 text-xs text-ink-600">{t("rawMaterialTransformation.form.sourceUpdatedAt", { date: formatDateTime(source.updatedAt, i18n.language) })}</p>
                        </div>
                        <div>
                            <p className="text-xs font-medium uppercase tracking-wide text-ink-600">{t("rawMaterialTransformation.form.sourceYield")}</p>
                            <p className="mt-1 flex items-center gap-2 text-lg font-semibold text-ink-900">
                                <Lock size={14} className="text-ink-600" aria-hidden="true" />
                                {source.yieldPercentage == null
                                    ? <span className="text-base text-danger">{t("rawMaterialTransformation.form.sourceYieldMissing")}</span>
                                    : <output aria-readonly="true">{source.yieldPercentage.toLocaleString(numberLocale(i18n.language), { maximumFractionDigits: 4 })} %</output>}
                            </p>
                        </div>
                        {hasPermission("rawMaterialTransformations:edit") && (
                            <Link to={`${UNPROCESSED_RAW_MATERIALS_PATH}/${source.id}/edit`} className="text-sm font-medium text-brand-700 underline dark:text-brand-300">
                                {t("rawMaterialTransformation.form.sourceEditInCatalog")}
                            </Link>
                        )}
                    </div>
                    <p className="mt-3 text-sm text-ink-900">
                        {t("rawMaterialTransformation.form.sourceUsage", { count: source.transformationCount })}
                        {others > 0 && ` ${t("rawMaterialTransformation.form.sourceSharedNotice", { count: others })}`}
                    </p>
                    <p className="mt-1 text-xs text-ink-600">{t("rawMaterialTransformation.form.sourceCostReadOnly")}</p>
                </div>
            )}
        </div>
    )
}
