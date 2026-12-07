import { useQuery } from "@tanstack/react-query"
import { useTranslation } from "react-i18next"
import { getProcessingCostsPaginatedAPI } from "@/feature/processingCost/api/processingCost.api"
import type { TransformationCostCategory, TransformationFormValues } from "@/feature/rawMaterialTransformation/schema/rawMaterialTransformation.schema"
import { formatUsdPerPound } from "@/feature/rawMaterialTransformation/constant/rawMaterialTransformation.constant"
import { overlappingManufacturingCost } from "@/feature/rawMaterialTransformation/util/costOverlap"
import { numberLocale } from "@/shared/format/number"

type Props = {
    category: TransformationCostCategory
    costs: Partial<TransformationFormValues["costs"][number]>[] | undefined
    includedEnergy: { usd: number; gtq: number }
}

// Avisos de cobro doble de una categoría de conceptos: la energía que ya trae la ruta (plantillas de equipo) y los
// conceptos que ya cubre un Costo adicional de fabricación. No bloquean: el admin decide.
export function TransformationCostNotices({ category, costs, includedEnergy }: Readonly<Props>) {
    const { t, i18n } = useTranslation()
    const manufacturing = useQuery({ queryKey: ["processingCosts", "manufacturing"], queryFn: () => getProcessingCostsPaginatedAPI({ page: 1, limit: 100 }), retry: false })
    const catalog = manufacturing.data?.data ?? []
    const rows = (costs ?? []).filter(cost => cost.category === category && (cost.amount ?? 0) > 0 && cost.conceptName)
    const overlaps = rows.flatMap(cost => {
        const match = overlappingManufacturingCost(cost.conceptName ?? "", catalog)
        return match ? [{ concept: cost.conceptName ?? "", match }] : []
    })
    const manualElectricity = category === "other" && rows.some(cost => /ELECTRIC|ENERG/i.test(cost.conceptName ?? ""))
    const showEnergy = category === "other" && includedEnergy.usd > 0
    if (!showEnergy && !overlaps.length) return null
    const value = (cost: (typeof catalog)[number]) => cost.currency === "GTQ" && cost.valueGtq != null
        ? `Q${cost.valueGtq.toLocaleString(numberLocale(i18n.language), { maximumFractionDigits: 12 })}/lb`
        : cost.calculationType === "percentage" ? `${cost.value}%` : `${formatUsdPerPound(cost.value, 6)}/lb`
    return <div className="mb-4 space-y-2 text-sm">
        {showEnergy && <p className="rounded-control border border-info-border bg-info-bg p-3 text-ink-900">{t("rawMaterialTransformation.form.energyIncluded", { usd: formatUsdPerPound(includedEnergy.usd, 6), gtq: includedEnergy.gtq.toFixed(4) })}</p>}
        {showEnergy && manualElectricity && <p role="alert" className="rounded-control border border-danger p-3 text-ink-900">{t("rawMaterialTransformation.form.energyDuplicated")}</p>}
        {overlaps.map(({ concept, match }) => <p key={`${concept}-${match.code ?? match.displayName}`} role="alert" className="rounded-control border border-warning-border bg-warning-bg p-3 text-ink-900">
            {t("rawMaterialTransformation.form.processingCostOverlap", { concept, cost: [match.code, match.displayName].filter(Boolean).join(" "), value: value(match) })}
        </p>)}
    </div>
}
