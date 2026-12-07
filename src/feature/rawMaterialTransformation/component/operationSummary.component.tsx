import { useTranslation } from "react-i18next"
import type { OperationSnapshot } from "@/feature/rawMaterialTransformation/schema/transformationOperation.schema"
import { formatIsoDateLabel } from "@/shared/format/businessDate"
import { numberLocale } from "@/shared/format/number"

export function OperationSummary({ snapshot }: Readonly<{ snapshot: OperationSnapshot }>) {
    const { t, i18n } = useTranslation()
    const amount = (value: number | string, decimals = 4) => Number(value).toLocaleString(numberLocale(i18n.language), { maximumFractionDigits: decimals })
    return <div className="space-y-3">
        <p className="text-sm text-ink-900">{snapshot.stages.some(row => row.selectionKey)
            ? <strong>{t("transformationOperation.selectedLineCount", { count: snapshot.stages.length })}</strong>
            : <><strong>{snapshot.configuration.displayName}</strong> · {t("transformationOperation.revision", { value: snapshot.configuration.revision })}</>}</p>
        <p className="text-sm text-ink-600">{t("transformationOperation.normalizedTo", { state: t(`transformationOperation.states.${snapshot.configuration.targetState}`) })}</p>
        <div className="overflow-x-auto rounded-control border border-line">
            <table className="w-full min-w-[780px] text-left text-sm text-ink-900">
                <thead className="bg-canvas"><tr>{["stage", "template", "inputState", "capacity", "conversion", "equivalent", "hourlyCost", "unitCost"].map(key => <th key={key} className="p-3 font-medium">{t(`transformationOperation.${key}`)}</th>)}</tr></thead>
                <tbody>{snapshot.stages.map((stage, index) => <tr key={stage.selectionKey ?? `${stage.stage}-${index}`} className="border-t border-line">
                    <td className="p-3">{t(`transformationOperation.stages.${stage.stage}`)}</td>
                    <td className="p-3">{stage.templateCode}<span className="block text-xs text-ink-600">{stage.lineName} · {stage.templateName} · {stage.shift} · {t("transformationOperation.revision", { value: stage.templateRevision })}</span>{stage.configurationName && <span className="block text-xs text-ink-600">{stage.configurationName} · {t("transformationOperation.revision", { value: stage.configurationRevision })}</span>}</td>
                    <td className="p-3">{t(`transformationOperation.states.${stage.inputState}`)}</td>
                    <td className="p-3 tabular-nums">{amount(stage.capacityLbPerHour)}</td>
                    <td className="p-3 tabular-nums">{stage.inputState === "raw_material" ? t("transformationOperation.conversionYieldLabel", { value: amount(stage.conversionPercentage) }) : `${amount(stage.conversionPercentage)}%`}</td>
                    <td className="p-3 tabular-nums">{amount(stage.equivalentLbPerHour)}</td>
                    <td className="p-3 tabular-nums">Q {amount(stage.hourlyCostGtq)}{stage.energy && <span className="block text-xs text-ink-600">{t("transformationOperation.energyHourly", { kw: amount(stage.energy.powerKw), rate: amount(stage.energy.energyRateGtqPerKwh, 8), value: amount(stage.energy.hourlyCostGtq, 2) })}</span>}{stage.depreciation && <span className="block text-xs text-ink-600">{t("transformationOperation.depreciationHourly", { value: amount(stage.depreciation.hourlyCostGtq, 4) })}</span>}</td>
                    <td className="p-3 font-semibold tabular-nums">$ {amount(stage.costUsdPerProcessedPound, 8)}{stage.energyCostUsdPerProcessedPound != null && <span className="block text-xs font-normal text-ink-600">{t("transformationOperation.energyUnitCost", { usd: amount(stage.energyCostUsdPerProcessedPound, 8), gtq: amount(stage.energyCostGtqPerPound ?? 0, 4) })}</span>}{stage.depreciationCostUsdPerProcessedPound != null && <span className="block text-xs font-normal text-ink-600">{t("transformationOperation.depreciationUnitCost", { usd: amount(stage.depreciationCostUsdPerProcessedPound, 8), gtq: amount(stage.depreciationCostGtqPerPound ?? 0, 4) })}</span>}</td>
                </tr>)}</tbody>
            </table>
        </div>
        <p className="text-xs text-ink-600">{t("transformationOperation.gtqPerUsd")}: {amount(snapshot.rate.gtqPerUsd, 8)} · {formatIsoDateLabel(snapshot.rate.rateDate, { year: "numeric", month: "short", day: "numeric" }, i18n.language)} · {snapshot.rate.source}</p>
    </div>
}
