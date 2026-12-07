import { groupProcessingCosts, processingCostLabel } from "../util/processingCostGroups"
import { packagingQuantity } from "../util/quotePackagingQuantity"
import { packagingName } from "@/shared/i18n/packagingName"
import type { ReactNode } from "react"
import { useTranslation } from "react-i18next"
import { Truck, Wheat, FlaskConical, PackageOpen, PackagePlus, Layers, FileSpreadsheet, SlidersHorizontal, Cog, TrendingUp } from "lucide-react"
import type { QuoteDocumentLine, QuoteLine } from "@/feature/quote/schema/quote.schema"
import type { QuoteProfitLine } from "@/feature/quote/schema/quoteOrderReview.schema"
import { hasQuoteAmounts, linePrice, pricePerBox } from "@/feature/quote/util/quoteAmounts"
import { Card } from "@/shared/component/card.component"
import { Chip } from "@/shared/component/chip.component"
import { Spinner } from "@/shared/component/spinner.component"
import { formatCurrency, formatUnitAmount } from "@/shared/format/currency"
import { numberLocale } from "@/shared/format/number"

type QuoteLineProfit = Pick<QuoteProfitLine, "netPounds" | "profitPerPound" | "profitTotal" | "finalPrice">

const volumeTierTones = { base: "fresh", medium: "frozen", high: "neutral", fourth: "neutral" } as const

type QuoteResultCardProps = {
    // Con montos (admin) o sin ellos (representante: precio pendiente de la revisión gerencial).
    result: QuoteDocumentLine | null
    isPending: boolean
    showCostBreakdown?: boolean
    // Transporte apagado para todos por ahora: default false e independiente de showCostBreakdown, que
    // sigue gobernando el resto del desglose que el admin sí ve.
    showTransport?: boolean
    // Aviso "cotización de referencia": solo lo activa el wizard del representante.
    showReferenceDisclaimer?: boolean
    // Ganancia por libra calculada por el backend (revisión gerencial o calculadora admin): se agrega
    // al final del desglose admin, después de todos los costos. Nunca se calcula en el navegador.
    profit?: QuoteLineProfit | null
    // Vista de administración/gerencia: tabla detallada de costos (como la hoja técnica) en lugar de los bloques
    // del desglose. El encabezado (total, palets, término) se mantiene igual.
    detailedCosts?: ReactNode
}

// Grupos de opciones: una fila elegida de un grupo se muestra como "Caja: caja de
// envío" en el desglose admin; una fila fija (optionGroup null) solo con su nombre.
function materialLineLabel(line: { code?: string; displayName: string; displayNameEn?: string | null; optionGroup: string | null }, language?: string): string {
    const name = line.code ? `${line.code} · ${packagingName(line, language)}` : packagingName(line, language)
    return line.optionGroup ? `${line.optionGroup}: ${name}` : name
}

function CostRow({
    label,
    quantityLabel,
    pricingLabel,
    lineTotal,
    format,
}: Readonly<{ label: string; quantityLabel?: string; pricingLabel?: ReactNode; lineTotal: number; format: (value: number) => string }>) {
    return (
        <div className="flex items-start justify-between gap-3 py-1.5 text-sm">
            <div className="min-w-0 flex-1 break-words">
                <p className="text-ink-900">{label}</p>
                {quantityLabel && <p className="text-xs text-ink-600">{quantityLabel}</p>}
                {pricingLabel && <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-ink-600">{pricingLabel}</div>}
            </div>
            <p className="shrink-0 font-medium text-ink-900">{format(lineTotal)}</p>
        </div>
    )
}

function CostSection({
    icon,
    title,
    subtotal,
    format,
    children,
}: Readonly<{
    icon: ReactNode
    title: string
    subtotal: number
    format: (value: number) => string
    children: ReactNode
}>) {
    return (
        <div className="border-t border-line pt-4 first:border-t-0 first:pt-0">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2 text-sm font-semibold uppercase tracking-wide text-ink-600">
                    {icon}
                    {title}
                </div>
                <p className="text-sm font-semibold text-ink-900">{format(subtotal)}</p>
            </div>
            <div className="divide-y divide-line/60">{children}</div>
        </div>
    )
}

// Desglose de costos por sección: solo para una línea con montos (las del admin).
function QuoteCostBreakdown({
    result,
    showCostBreakdown,
    showTransport,
    profit,
}: Readonly<{ result: QuoteLine; showCostBreakdown: boolean; showTransport: boolean; profit?: QuoteLineProfit | null }>) {
    const { t, i18n } = useTranslation()
    const format = formatCurrency
    const { breakdown } = result
    const materialPricingLabel = (line: Pick<QuoteLine["breakdown"]["palletMaterials"][number], "unitCost" | "volumePricing">) => line.volumePricing
        ? <>
            <Chip tone={volumeTierTones[line.volumePricing.tier]}>{t(`packaging.volumePricing.${line.volumePricing.tier === "base" ? "low" : line.volumePricing.tier}`)}</Chip>
            <span>{t("packaging.volumePricing.appliedDetails", {
                quantity: line.volumePricing.materialQuantity.toLocaleString(numberLocale(i18n.language), { maximumFractionDigits: 2 }),
                cost: line.unitCost.toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: 12 }),
            })}</span>
            {line.volumePricing.priceTier && line.volumePricing.priceTier !== line.volumePricing.tier && <span>{t("packaging.volumePricing.fallback", { costType: t(`packaging.volumePricing.${line.volumePricing.priceTier}Cost`) })}</span>}
        </> : undefined

    return (
        <div className="space-y-4">
            {showCostBreakdown && breakdown.production && <p className="text-sm text-ink-600">{t("quote.production.productCode")}: {breakdown.production.skuCode || t("quote.production.customNoSku")}</p>}
            {showCostBreakdown && breakdown.rawMaterials.length > 0 && (
                <CostSection
                    icon={<Wheat size={15} />}
                    title={t("site.quoteRequest.result.rawMaterials")}
                    subtotal={result.rawMaterialCost}
                    format={format}
                >
                    {breakdown.rawMaterials.map((line) => (
                        <CostRow
                            key={line.rawMaterialId}
                            label={line.code ? `${line.code} · ${line.displayName}` : line.displayName}
                            quantityLabel={t("site.quoteRequest.result.unitsQuantity", {
                                count: line.totalUnits.toLocaleString("es-MX"),
                            })}
                            lineTotal={line.lineTotal}
                            format={format}
                        />
                    ))}
                </CostSection>
            )}

            {showCostBreakdown && breakdown.ingredients && breakdown.ingredients.length > 0 && (
                <CostSection
                    icon={<FlaskConical size={15} />}
                    title={t("site.quoteRequest.result.ingredients")}
                    subtotal={result.ingredientCost ?? 0}
                    format={format}
                >
                    {breakdown.ingredients.map((line) => (
                        <CostRow
                            key={line.ingredientId}
                            label={t("site.quoteRequest.result.ingredientLabel", {
                                name: line.code ? `${line.code} · ${line.displayName}` : line.displayName,
                                grams: line.gramsPerUnit.toLocaleString("es-MX", { maximumFractionDigits: 3 }),
                            })}
                            quantityLabel={t("site.quoteRequest.result.unitsQuantity", {
                                count: line.totalUnits.toLocaleString("es-MX"),
                            })}
                            lineTotal={line.lineTotal}
                            format={format}
                        />
                    ))}
                </CostSection>
            )}

            {showCostBreakdown && breakdown.unitMaterials && breakdown.unitMaterials.length > 0 && (
                <CostSection
                    icon={<PackageOpen size={15} />}
                    title={t("site.quoteRequest.result.unitPackaging")}
                    subtotal={result.unitPackagingCost}
                    format={format}
                >
                    {breakdown.unitMaterials.map((line) => (
                        <CostRow
                            key={line.packagingId}
                            label={materialLineLabel(line, i18n.language)}
                            pricingLabel={materialPricingLabel(line)}
                            quantityLabel={t("site.quoteRequest.result.materialQuantity", {
                                count: packagingQuantity(line)?.toLocaleString(numberLocale(i18n.language), { maximumFractionDigits: 6 }) ?? "—",
                            })}
                            lineTotal={line.lineTotal}
                            format={format}
                        />
                    ))}
                </CostSection>
            )}

            {showCostBreakdown && breakdown.intermediateMaterials && breakdown.intermediateMaterials.length > 0 && (
                <CostSection
                    icon={<PackagePlus size={15} />}
                    title={t("site.quoteRequest.result.intermediatePackaging")}
                    subtotal={result.intermediatePackagingCost}
                    format={format}
                >
                    {breakdown.intermediateMaterials.map((line) => (
                        <CostRow
                            key={line.packagingId}
                            label={materialLineLabel(line, i18n.language)}
                            pricingLabel={materialPricingLabel(line)}
                            quantityLabel={t("site.quoteRequest.result.intermediatePackagesQuantity", {
                                count: line.packagesNeeded.toLocaleString("es-MX"),
                            })}
                            lineTotal={line.lineTotal}
                            format={format}
                        />
                    ))}
                </CostSection>
            )}

            {/* Forma de surtido: explica por qué un PCT sale más barato (no lleva reempaque). */}
            {showCostBreakdown && breakdown.fulfillment && (
                <p className="rounded-control border border-line bg-canvas px-3 py-2 text-sm text-ink-900">
                    <span className="font-medium">{t("site.quoteRequest.result.fulfillment.title")}: </span>
                    {t(`productVariant.form.fulfillmentRouteOptions.${breakdown.fulfillment.route}`)}
                    <span className="text-ink-600"> · {t(`site.quoteRequest.result.fulfillment.source.${breakdown.fulfillment.source}`)}</span>
                </p>
            )}

            {showCostBreakdown && groupProcessingCosts(breakdown).map(group => (
                <CostSection key={group.type} icon={<Cog size={15} />}
                    title={t(group.type === "unclassified" ? "quote.costGroups.unclassified" : `processingCost.form.costTypeOptions.${group.type}`)}
                    subtotal={group.subtotal} format={format}>
                    {group.entries.map(({ kind, line }) => <CostRow key={`${kind}-${line.processingCostId}`}
                        label={processingCostLabel(line)}
                        quantityLabel={kind === "percentage" ? t("site.quoteRequest.result.percentageOfBase", { value: line.value }) : kind === "per_pallet" ? t("quote.deliveryTerm.palletLine", { count: line.pallets, value: line.value.toLocaleString(numberLocale(i18n.language), { maximumFractionDigits: 8 }) }) : undefined}
                        pricingLabel={<>{kind === "per_pallet" && line.currency === "GTQ" && <span>{t("quote.deliveryTerm.conversion", { value: line.valueGtq, rate: line.gtqPerUsd, date: line.rateDate })}</span>}</>}
                        lineTotal={line.lineTotal} format={format} />)}
                </CostSection>
            ))}

            {showCostBreakdown && breakdown.repacking && (
                <CostSection icon={<Cog size={15} />} title={t("site.quoteRequest.result.repacking")} subtotal={breakdown.repacking.lineTotal} format={format}>
                    {breakdown.repacking && (
                        <CostRow
                            key="repacking"
                            label={breakdown.repacking.isProvisional
                                ? `${t("site.quoteRequest.result.repacking")} (${t("site.quoteRequest.result.provisional")})`
                                : t("site.quoteRequest.result.repacking")}
                            quantityLabel={t("site.quoteRequest.result.repackingDetail", {
                                template: breakdown.repacking.templateCode,
                                lbPerHour: breakdown.repacking.capacityLbPerHour.toLocaleString(numberLocale(i18n.language)),
                                hourly: breakdown.repacking.hourlyCostGtq.toLocaleString(numberLocale(i18n.language), { maximumFractionDigits: 2 }),
                            })}
                            lineTotal={breakdown.repacking.lineTotal}
                            format={format}
                        />
                    )}
                </CostSection>
            )}

            {showCostBreakdown && breakdown.palletMaterials.length > 0 && (
                <CostSection
                    icon={<Layers size={15} />}
                    title={t("site.quoteRequest.result.palletMaterials")}
                    subtotal={result.palletMaterialCost}
                    format={format}
                >
                    {breakdown.palletMaterials.map((line) => (
                        <CostRow
                            key={line.packagingId}
                            label={materialLineLabel(line, i18n.language)}
                            pricingLabel={materialPricingLabel(line)}
                            quantityLabel={t("site.quoteRequest.result.materialQuantity", { count: packagingQuantity(line)?.toLocaleString(numberLocale(i18n.language), { maximumFractionDigits: 6 }) ?? "—" })}
                            lineTotal={line.lineTotal}
                            format={format}
                        />
                    ))}
                </CostSection>
            )}

            {showTransport && (
                <CostSection
                    icon={<Truck size={15} />}
                    title={t("site.quoteRequest.result.transport")}
                    subtotal={result.transportCost}
                    format={format}
                >
                    <CostRow label={breakdown.transport.displayName} lineTotal={result.transportCost} format={format} />
                </CostSection>
            )}

            {showCostBreakdown && breakdown.adjustment && (
                <CostSection
                    icon={<SlidersHorizontal size={15} />}
                    title={t("site.quoteRequest.result.adjustment")}
                    subtotal={breakdown.adjustment.lineTotal}
                    format={format}
                >
                    <CostRow
                        label={t("site.quoteRequest.result.adjustment")}
                        quantityLabel={t("site.quoteRequest.result.adjustmentDetail", {
                            unitCost: format(breakdown.adjustment.unitCost),
                            count: breakdown.adjustment.totalUnits.toLocaleString("es-MX"),
                        })}
                        lineTotal={breakdown.adjustment.lineTotal}
                        format={format}
                    />
                </CostSection>
            )}

            {profit && <QuoteProfitSection totalCost={result.totalCost} profit={profit} />}
        </div>
    )
}

// Ganancia de la línea, fuera del costo: costo total + ganancia por libra × libras netas = precio final.
function QuoteProfitSection({ totalCost, profit }: Readonly<{ totalCost: number; profit: QuoteLineProfit }>) {
    const { t, i18n } = useTranslation()
    const format = formatCurrency
    const pounds = profit.netPounds.toLocaleString(numberLocale(i18n.language), { maximumFractionDigits: 2 })

    return (
        <CostSection icon={<TrendingUp size={15} />} title={t("quote.profit.title")} subtotal={profit.profitTotal} format={format}>
            <CostRow label={t("quote.profit.totalCost")} lineTotal={totalCost} format={format} />
            <CostRow
                label={t("quote.profit.perPound", { amount: formatUnitAmount(profit.profitPerPound) })}
                quantityLabel={t("quote.profit.netPounds", { pounds })}
                lineTotal={profit.profitTotal}
                format={format}
            />
            <div className="flex items-start justify-between gap-3 py-2 text-sm">
                <p className="font-semibold text-ink-900">{t("quote.profit.finalPrice")}</p>
                <p className="shrink-0 font-display text-base font-extrabold text-ink-900">{format(profit.finalPrice)}</p>
            </div>
        </CostSection>
    )
}

export function QuoteResultCard({
    result,
    isPending,
    showCostBreakdown = true,
    showTransport = false,
    showReferenceDisclaimer = false,
    profit,
    detailedCosts,
}: Readonly<QuoteResultCardProps>) {
    const { t } = useTranslation()
    // Sistema solo en USD: los montos se muestran con el formatter compartido.
    const format = formatCurrency

    if (isPending) {
        return (
            <Card className="flex min-h-80 items-center justify-center">
                <Spinner />
            </Card>
        )
    }

    if (!result) {
        return (
            <Card className="flex min-h-80 flex-col items-center justify-center gap-3 text-center">
                <FileSpreadsheet className="h-10 w-10 text-ink-400" />
                <p className="max-w-xs text-ink-600">{t("site.quoteRequest.result.empty")}</p>
            </Card>
        )
    }

    const amounts = hasQuoteAmounts(result) ? result : null
    const price = linePrice(result)
    const perBox = pricePerBox(result, price)

    return (
        <Card>
            <div className={`mb-5 flex items-start gap-3 border-b border-line pb-5 ${showTransport && amounts ? "justify-between" : "justify-end"}`}>
                {showTransport && amounts && (
                    <div>
                        <p className="text-xs font-semibold uppercase tracking-wide text-ink-600">
                            {t("site.quoteRequest.result.destination")}
                        </p>
                        <p className="font-display text-lg font-bold text-ink-900">{amounts.breakdown.transport.displayName}</p>
                    </div>
                )}
                {price !== null ? (
                    <div className="text-right">
                        <p className="text-xs font-semibold uppercase tracking-wide text-ink-600">
                            {t("site.quoteRequest.result.total")}
                        </p>
                        <p className="font-display text-2xl font-extrabold text-ink-900">{format(price)}</p>
                    </div>
                ) : (
                    // Representante: sin montos hasta la revisión gerencial.
                    <div className="text-right">
                        <p className="font-semibold text-ink-900">{t("quote.pendingReview.title")}</p>
                        <p className="mt-1 text-sm text-ink-600">{t("quote.pendingReview.description")}</p>
                    </div>
                )}
            </div>

            {/* Aviso "cotización de referencia" (solo representante), cerca del total. */}
            {showReferenceDisclaimer && (
                <p className="mb-5 rounded-[10px] border border-danger-border bg-danger-bg px-3 py-2.5 text-sm font-medium text-danger">
                    {t("site.quoteRequest.result.referenceDisclaimer")}
                </p>
            )}

            <div className={`mb-5 grid gap-3 text-center ${perBox !== null ? "grid-cols-2 sm:grid-cols-4" : price !== null ? "grid-cols-3" : "grid-cols-2"}`}>
                <div className="rounded-[10px] bg-canvas p-3">
                    <p className="text-lg font-bold text-ink-900">{result.requestedPallets}</p>
                    <p className="text-xs text-ink-600">{t("site.quoteRequest.result.pallets")}</p>
                </div>
                {/* El representante ve cajas por palet; el total de unidades es un dato interno que solo ve el admin. */}
                {showCostBreakdown ? (
                    <div className="rounded-[10px] bg-canvas p-3">
                        <p className="text-lg font-bold text-ink-900">{result.totalUnits.toLocaleString("es-MX")}</p>
                        <p className="text-xs text-ink-600">{t("site.quoteRequest.result.units")}</p>
                    </div>
                ) : (
                    <div className="rounded-[10px] bg-canvas p-3">
                        <p className="text-lg font-bold text-ink-900">{result.boxesPerPallet ?? "-"}</p>
                        <p className="text-xs text-ink-600">{t("site.quoteRequest.result.boxesPerPallet")}</p>
                    </div>
                )}
                {price !== null && (
                    <div className="rounded-[10px] bg-canvas p-3">
                        <p className="text-lg font-bold text-ink-900">{format(price / result.requestedPallets)}</p>
                        <p className="text-xs text-ink-600">{t("site.quoteRequest.result.perPallet")}</p>
                    </div>
                )}
                {/* Precio por caja = total ÷ (palets × cajas por palet). */}
                {perBox !== null && (
                    <div className="rounded-[10px] bg-canvas p-3">
                        <p className="text-lg font-bold text-ink-900">{format(perBox)}</p>
                        <p className="text-xs text-ink-600">{t("site.quoteRequest.result.perBox")}</p>
                    </div>
                )}
            </div>

            {result.breakdown.deliveryTerm && <p className="mb-4 rounded-control border border-line bg-canvas p-3 text-sm text-ink-900">{t("quote.deliveryTerm.label")}: {t(`quote.deliveryTerm.options.${result.breakdown.deliveryTerm}`)}</p>}
            {amounts && showCostBreakdown && result.breakdown.deliveryTerm === "exw" && <p className="mb-4 text-sm text-ink-600">{t("quote.deliveryTerm.exwNote")}</p>}
            {amounts && (detailedCosts ?? <QuoteCostBreakdown result={amounts} showCostBreakdown={showCostBreakdown} showTransport={showTransport} profit={profit} />)}
        </Card>
    )
}
