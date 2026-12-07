import { useTranslation } from "react-i18next"
import type { QuoteProfitLine } from "@/feature/quote/schema/quoteOrderReview.schema"
import type { QuoteCostDetail, QuoteCostRow } from "@/feature/quote/schema/quoteCostDetail.schema"
import { numberLocale } from "@/shared/format/number"

type Props = {
    technical: QuoteCostDetail & { rows: QuoteCostRow[] }
    profit?: Pick<QuoteProfitLine, "netPounds" | "profitPerPound" | "profitTotal" | "finalPrice"> | null
}

// Desglose de costos de una cotización para administración y gerencia, con las mismas filas y columnas que la hoja técnica de costos
// (Excel). Arriba, los indicadores; al final, costo → ganancia → precio final, que cambian al calcular la ganancia.
export function QuoteCostTable({ technical, profit = null }: Readonly<Props>) {
    const { t, i18n } = useTranslation()
    const locale = numberLocale(i18n.language)
    const fmt = (value: number, max = 4, min = 2) => value.toLocaleString(locale, { minimumFractionDigits: min, maximumFractionDigits: max })
    const usd = (value: number, max = 2) => `$${fmt(value, max)}`
    const money = (value: number, currency: "USD" | "GTQ", max = 6) => `${currency === "GTQ" ? "Q" : "$"}${fmt(value, max)}`

    const pounds = technical.totalPounds
    const costPerPound = technical.rows.reduce((sum, row) => sum + row.usdPerPound, 0)
    const totalCost = technical.totalCost
    const kpis = [
        { label: t("quote.costTable.kpi.pounds"), value: `${fmt(pounds, 2)} lb` },
        { label: t("quote.costTable.kpi.costPerPound"), value: usd(pounds ? totalCost / pounds : costPerPound, 4) },
        { label: t("quote.costTable.kpi.totalCost"), value: usd(totalCost) },
        ...(profit ? [
            { label: t("quote.costTable.kpi.profitPerPound"), value: usd(profit.profitPerPound, 4) },
            { label: t("quote.costTable.kpi.finalPrice"), value: usd(profit.finalPrice), strong: true },
        ] : []),
    ]

    const head = ["rubro", "item", "resource", "quantity", "unitCost", "cost", "finishedUnits", "costPerFinished", "rate", "usdPerPound", "usdTotal"] as const
    const right = new Set(["quantity", "unitCost", "cost", "finishedUnits", "costPerFinished", "rate", "usdPerPound", "usdTotal"])

    return (
        <div className="space-y-4">
            <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
                {kpis.map(kpi => (
                    <div key={kpi.label} className={`rounded-panel border p-3 ${kpi.strong ? "border-brand-700 bg-brand-300/15" : "border-line bg-canvas"}`}>
                        <dt className="text-xs font-medium uppercase tracking-wide text-ink-600">{kpi.label}</dt>
                        <dd className={`mt-1 tabular-nums ${kpi.strong ? "text-lg font-extrabold text-ink-900" : "font-semibold text-ink-900"}`}>{kpi.value}</dd>
                    </div>
                ))}
            </dl>

            <div className="overflow-x-auto rounded-panel border border-line bg-surface">
                <table className="w-full min-w-max border-collapse text-left text-xs tabular-nums sm:text-sm">
                    <thead>
                        <tr className="bg-brand-700 text-white">
                            {head.map(key => <th key={key} scope="col" className={`whitespace-nowrap px-3 py-2.5 text-xs font-semibold uppercase tracking-wide ${right.has(key) ? "text-right" : ""}`}>
                                {t(`quote.costTable.columns.${key}`)}
                            </th>)}
                        </tr>
                    </thead>
                    <tbody>
                        {technical.rows.map((row, index) => {
                            const cost = row.quantity * row.unitCost
                            const perFinished = row.finishedUnits ? cost / row.finishedUnits : 0
                            return (
                                <tr key={`${row.code}-${index}`} className={`border-b border-line ${index % 2 ? "bg-canvas/60" : ""} ${row.emphasis ? "font-semibold" : ""}`}>
                                    <td className="whitespace-nowrap px-3 py-2 text-ink-900">{row.rubro}</td>
                                    <td className="px-3 py-2">
                                        <span className="block whitespace-nowrap font-mono text-xs text-ink-600">{row.code || "—"}</span>
                                        <span className="block max-w-72 text-ink-900">{row.name}</span>
                                    </td>
                                    <td className="whitespace-nowrap px-3 py-2 text-ink-600">{row.resourceType}</td>
                                    <td className="whitespace-nowrap px-3 py-2 text-right">{fmt(row.quantity, 4)} <span className="text-ink-600">{row.unit}</span></td>
                                    <td className="whitespace-nowrap px-3 py-2 text-right">{money(row.unitCost, row.currency, 8)}</td>
                                    <td className="whitespace-nowrap px-3 py-2 text-right">{money(cost, row.currency, 4)}</td>
                                    <td className="whitespace-nowrap px-3 py-2 text-right">{fmt(row.finishedUnits, 2)} <span className="text-ink-600">{row.finishedUnit}</span></td>
                                    <td className="whitespace-nowrap px-3 py-2 text-right">{money(perFinished, row.currency, 6)}</td>
                                    <td className="whitespace-nowrap px-3 py-2 text-right text-ink-600">{row.rate ? fmt(row.rate, 6) : "—"}</td>
                                    <td className="whitespace-nowrap px-3 py-2 text-right font-medium">{usd(row.usdPerPound, 6)}</td>
                                    <td className="whitespace-nowrap px-3 py-2 text-right">{usd(row.usdPerPound * pounds, 4)}</td>
                                </tr>
                            )
                        })}
                    </tbody>
                    <tfoot>
                        <tr className="border-t-2 border-line bg-canvas font-semibold">
                            <td colSpan={9} className="px-3 py-2.5 text-ink-900">{t("quote.costTable.footer.cost")}</td>
                            <td className="whitespace-nowrap px-3 py-2.5 text-right">{usd(costPerPound, 6)}</td>
                            <td className="whitespace-nowrap px-3 py-2.5 text-right">{usd(totalCost, 4)}</td>
                        </tr>
                        {profit ? <>
                            <tr className="bg-canvas">
                                <td colSpan={9} className="px-3 py-2.5 text-ink-900">{t("quote.costTable.footer.profit")}</td>
                                <td className="whitespace-nowrap px-3 py-2.5 text-right">{usd(profit.profitPerPound, 4)}</td>
                                <td className="whitespace-nowrap px-3 py-2.5 text-right">{usd(profit.profitTotal, 4)}</td>
                            </tr>
                            <tr className="bg-brand-300/20 text-base font-extrabold">
                                <td colSpan={9} className="px-3 py-3 text-ink-900">{t("quote.costTable.footer.finalPrice")}</td>
                                <td className="whitespace-nowrap px-3 py-3 text-right">{usd(profit.netPounds ? profit.finalPrice / profit.netPounds : 0, 4)}</td>
                                <td className="whitespace-nowrap px-3 py-3 text-right">{usd(profit.finalPrice)}</td>
                            </tr>
                        </> : (
                            <tr>
                                <td colSpan={11} className="px-3 py-2.5 text-sm text-ink-600">{t("quote.costTable.footer.noProfit")}</td>
                            </tr>
                        )}
                    </tfoot>
                </table>
            </div>
            <p className="text-xs text-ink-600">{t("quote.costTable.note")}</p>
        </div>
    )
}
