import { useTranslation } from "react-i18next"
import type { TransformationQuantitySnapshot } from "@/feature/rawMaterialTransformation/schema/rawMaterialTransformation.schema"
import { formatCurrency } from "@/shared/format/currency"
import { numberLocale } from "@/shared/format/number"

export function TransformationQuantitySummary({ snapshot }: Readonly<{ snapshot?: TransformationQuantitySnapshot | null }>) {
    const { t, i18n } = useTranslation()
    const number = (value: number) => new Intl.NumberFormat(numberLocale(i18n.language), { maximumFractionDigits: 4 }).format(value)
    if (!snapshot) return <p className="mb-4 text-sm text-ink-600">{t("rawMaterialTransformation.quantity.missing")}</p>
    const weights = [
        ["input", snapshot.inputQuantityPounds],
        ["output", snapshot.expectedOutputPounds],
        ["loss", snapshot.expectedLossPounds],
    ] as const
    return (
        <section className="mb-6 rounded-panel border border-line bg-canvas p-4" aria-label={t("rawMaterialTransformation.quantity.title")}>
            <h3 className="font-semibold text-ink-900">{t("rawMaterialTransformation.quantity.title")}</h3>
            <dl className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {weights.map(([key, amount]) => <div key={key} className="min-w-0">
                    <dt className="text-sm text-ink-600">{t(`rawMaterialTransformation.quantity.${key}`)}</dt>
                    <dd className="mt-1 break-words font-semibold tabular-nums text-ink-900">{number(amount)} lb</dd>
                </div>)}
                <div className="min-w-0">
                    <dt className="text-sm text-ink-600">{t("rawMaterialTransformation.quantity.total")}</dt>
                    <dd className="mt-1 break-words font-semibold tabular-nums text-brand-700 dark:text-brand-300">{formatCurrency(snapshot.totalCostUsd)} USD</dd>
                </div>
            </dl>
            {snapshot.stages.length > 0 && <div className="mt-4 border-t border-line pt-3">
                <p className="text-sm font-medium text-ink-900">{t("rawMaterialTransformation.quantity.hours")}</p>
                <dl className="mt-2 grid gap-x-6 gap-y-2 sm:grid-cols-2">
                    {snapshot.stages.map((row, index) => <div key={row.selectionKey ?? `${row.stage}-${index}`} className="flex justify-between gap-3 text-sm">
                        <dt className="text-ink-600">{t(`transformationOperation.stages.${row.stage}`)}{row.lineName && <span className="block text-xs">{row.lineName} · {row.templateName}</span>}</dt>
                        <dd className="shrink-0 tabular-nums text-ink-900">{number(row.estimatedHours)} h</dd>
                    </div>)}
                </dl>
                <p className="mt-2 text-xs text-ink-600">{t("rawMaterialTransformation.quantity.hoursHint")}</p>
            </div>}
            <p className="mt-3 text-xs text-ink-600">{t("rawMaterialTransformation.quantity.hint")}</p>
        </section>
    )
}
