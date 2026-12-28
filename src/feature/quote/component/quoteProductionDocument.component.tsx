import { Document, Page, View, Text, StyleSheet } from "@react-pdf/renderer"
import { useTranslation } from "react-i18next"
import type { QuoteLine } from "../schema/quote.schema"
import { productionMaterials, consolidateProductionMaterials, consolidateProductionSupply, expectsProductionSupply, productionSupply } from "../util/quoteProductionData"
import type { ConsolidatedSupply, ProductionMaterial, ProductionSupply } from "../util/quoteProductionData"
import { numberLocale } from "@/shared/format/number"

const styles = StyleSheet.create({
    page: { padding: 32, paddingBottom: 44, fontSize: 9, fontFamily: "Helvetica", color: "#0f2e1e" },
    title: { fontSize: 19, fontFamily: "Helvetica-Bold", marginBottom: 12 },
    heading: { fontSize: 12, fontFamily: "Helvetica-Bold", marginTop: 16, marginBottom: 8 },
    detail: { marginBottom: 5 },
    row: { flexDirection: "row", borderBottomWidth: 0.5, borderBottomColor: "#dce4de", paddingVertical: 6 },
    code: { width: "20%", paddingRight: 6 }, name: { width: "42%", paddingRight: 6 }, recipe: { width: "18%", paddingRight: 6 }, quantity: { width: "20%", textAlign: "right" },
    header: { backgroundColor: "#eff4ef", fontFamily: "Helvetica-Bold" },
    footer: { position: "absolute", bottom: 20, left: 32, right: 32, textAlign: "right", fontSize: 8 },
    supplyMaterial: { width: "28%", paddingRight: 6 }, supplyHow: { width: "36%", paddingRight: 6 }, supplyPounds: { width: "12%", textAlign: "right" },
    supplyCode: { width: "16%", paddingRight: 6 }, supplyName: { width: "28%", paddingRight: 6 }, supplyTotalHow: { width: "36%", paddingRight: 6 }, supplyTotal: { width: "20%", textAlign: "right" },
    muted: { fontSize: 7.5, color: "#4b5d52", marginTop: 2 },
    note: { marginTop: 4, fontSize: 8, color: "#4b5d52" },
})

const formatNumber = (value: number, language: string) => value.toLocaleString(numberLocale(language), { maximumFractionDigits: 2 })

// Materia prima a transformar o comprar de UNA línea, con las libras de esa cotización (calculadas al cotizar).
function SupplyTable({ rows }: Readonly<{ rows: ProductionSupply[] }>) {
    const { t, i18n } = useTranslation()
    const pounds = (value: number) => `${formatNumber(value, i18n.language)} lb`
    if (!rows.length) return null
    return <View>
        <Text style={styles.heading} minPresenceAhead={65}>{t("quote.production.supply.title")}</Text>
        <View style={[styles.row, styles.header]} wrap={false}>
            <Text style={styles.supplyMaterial}>{t("quote.production.supply.material")}</Text><Text style={styles.supplyHow}>{t("quote.production.supply.how")}</Text>
            <Text style={styles.supplyPounds}>{t("quote.production.supply.inProduct")}</Text><Text style={styles.supplyPounds}>{t("quote.production.supply.toTransform")}</Text><Text style={styles.supplyPounds}>{t("quote.production.supply.loss")}</Text>
        </View>
        {rows.map((row, index) => {
            const transformation = row.supply === "transformed" ? row.transformation : undefined
            return <View key={`${row.rawMaterialId}:${index}`} style={styles.row} wrap={false}>
                <Text style={styles.supplyMaterial}>{[row.code, row.displayName].filter(Boolean).join(" · ")}</Text>
                <View style={styles.supplyHow}>
                    <Text>{transformation
                        ? t("quote.production.supply.transformed", { code: transformation.sourceCode, name: transformation.sourceName, yield: formatNumber(transformation.yieldPercentage, i18n.language) })
                        : t(row.supply === "imported" ? "quote.production.supply.imported" : "quote.production.supply.untracked")}</Text>
                    {transformation?.stages.map((stage, stageIndex) => <Text key={stageIndex} style={styles.muted}>
                        {t("quote.production.supply.stageHours", { stage: t(`transformationOperation.stages.${stage.stage}`), line: stage.templateCode, hours: formatNumber(stage.estimatedHours, i18n.language) })}
                    </Text>)}
                </View>
                <Text style={styles.supplyPounds}>{pounds(row.requiredPounds)}</Text>
                <Text style={styles.supplyPounds}>{transformation ? pounds(transformation.inputPounds) : "—"}</Text>
                <Text style={styles.supplyPounds}>{transformation ? pounds(transformation.lossPounds) : "—"}</Text>
            </View>
        })}
        {rows.some(row => row.transformation?.stages.length) && <Text style={styles.note}>{t("quote.production.supply.hoursNote")}</Text>}
    </View>
}

function LineSupply({ line }: Readonly<{ line: QuoteLine }>) {
    const { t } = useTranslation()
    const rows = productionSupply(line)
    if (rows) return <SupplyTable rows={rows} />
    return expectsProductionSupply(line) ? <Text style={styles.note}>{t("quote.production.supply.unavailable")}</Text> : null
}

// Total del pedido: origen a transformar (sumado por código de origen) y PCI a comprar.
function ConsolidatedSupplyTable({ rows, missingLines }: Readonly<{ rows: ConsolidatedSupply[]; missingLines: number }>) {
    const { t, i18n } = useTranslation()
    const how = (row: ConsolidatedSupply) => row.supply === "transformed"
        ? t("quote.production.supply.transformInto", { outputs: row.outputs.join(", "), loss: formatNumber(row.lossPounds ?? 0, i18n.language) })
        : t(row.supply === "imported" ? "quote.production.supply.buy" : "quote.production.supply.untracked")
    if (!rows.length && !missingLines) return null
    return <View>
        <Text style={styles.heading} minPresenceAhead={65}>{t("quote.production.supply.consolidatedTitle")}</Text>
        {rows.length > 0 && <View style={[styles.row, styles.header]} wrap={false}>
            <Text style={styles.supplyCode}>{t("quote.production.code")}</Text><Text style={styles.supplyName}>{t("quote.production.supply.material")}</Text>
            <Text style={styles.supplyTotalHow}>{t("quote.production.supply.how")}</Text><Text style={styles.supplyTotal}>{t("quote.production.supply.pounds")}</Text>
        </View>}
        {rows.map((row, index) => <View key={`${row.supply}:${row.code}:${index}`} style={styles.row} wrap={false}>
            <Text style={styles.supplyCode}>{row.code || t("quote.production.unavailable")}</Text>
            <Text style={styles.supplyName}>{row.name}</Text>
            <Text style={styles.supplyTotalHow}>{how(row)}</Text>
            <Text style={styles.supplyTotal}>{formatNumber(row.pounds, i18n.language)} lb</Text>
        </View>)}
        {missingLines > 0 && <Text style={styles.note}>{t("quote.production.supply.missingLines", { count: missingLines })}</Text>}
    </View>
}

export type ProductionReportProps = { lines: QuoteLine[]; clientName: string; orderId: string; salespersonName?: string; quoteDate: Date }

function MaterialTable({ title, rows }: Readonly<{ title: string; rows: ProductionMaterial[] }>) {
    const { t, i18n } = useTranslation()
    const number = (value: number) => value.toLocaleString(numberLocale(i18n.language), { maximumFractionDigits: 6 })
    if (!rows.length) return null
    return <View>
        <Text style={styles.heading} minPresenceAhead={65}>{title}</Text>
        <View style={[styles.row, styles.header]} wrap={false}>
            <Text style={styles.code}>{t("quote.production.code")}</Text><Text style={styles.name}>{t("quote.production.material")}</Text><Text style={styles.recipe}>{t("quote.production.recipe")}</Text><Text style={styles.quantity}>{t("quote.production.required")}</Text>
        </View>
        {rows.map((row, index) => <View key={`${row.code}:${index}`} style={styles.row} wrap={false}>
            <Text style={styles.code}>{row.code || t("quote.production.unavailable")}</Text>
            <Text style={styles.name}>{row.group ? `${row.group}: ` : ""}{row.name}</Text>
            <Text style={styles.recipe}>{row.percentage == null ? "" : `${number(row.percentage)}%`}{row.perUnitGrams == null ? "" : `\n${number(row.perUnitGrams)} g/${t("quote.production.unit")}`}</Text>
            <Text style={styles.quantity}>{row.quantity == null ? t("quote.production.unavailable") : `${number(row.quantity)} ${row.unit === "units" ? t("quote.production.units") : row.unit}`}</Text>
        </View>)}
    </View>
}

export function QuoteProductionDocument({ lines, clientName, orderId, salespersonName, quoteDate }: Readonly<ProductionReportProps>) {
    const { t, i18n } = useTranslation()
    return <Document title={t("quote.production.title")}>
        <Page size="LETTER" style={styles.page}>
            <Text style={styles.title}>{t("quote.production.title")}</Text>
            <Text style={styles.detail}>{t("quote.production.order")}: {orderId}</Text>
            <Text style={styles.detail}>{t("quote.production.clientName")}: {clientName || t("quote.production.unavailable")}</Text>
            <Text style={styles.detail}>{t("quote.production.salesperson")}: {salespersonName || t("quote.production.unavailable")}</Text>
            <Text style={styles.detail}>{t("quote.production.date")}: {quoteDate.toLocaleDateString(i18n.language, { timeZone: "America/Guatemala" })}</Text>
            <Text style={styles.detail}>{t("quote.production.purpose")}</Text>
            {lines.map((line, index) => {
                const production = line.breakdown.production
                const materials = productionMaterials(line, i18n.language)
                return <View key={index} break={index > 0}>
                    {index > 0 && <Text style={styles.detail}>{t("quote.production.order")}: {orderId} · {clientName}</Text>}
                    <Text style={styles.heading} minPresenceAhead={100}>{index + 1}. {line.productDisplayName}</Text>
                    <Text style={styles.detail}>{line.variantLabel ?? ""}</Text>
                    <Text style={styles.detail}>{t("quote.production.productCode")}: {production?.skuCode || t(production?.kind === "customizable" ? "quote.production.customNoSku" : "quote.production.unavailable")}</Text>
                    {production?.productId != null && <Text style={styles.detail}>{t("quote.production.productId")}: {production.productId}</Text>}
                    <Text style={styles.detail}>{t("quote.production.pallets")}: {line.requestedPallets} · {t("quote.production.totalUnits")}: {line.totalUnits}</Text>
                    {production && <Text style={styles.detail}>{t("quote.production.boxesPerPallet")}: {production.boxesPerPallet} · {t("quote.production.unitsPerBox")}: {production.bagsPerBox} · {t("quote.production.totalBoxes")}: {production.boxesPerPallet * line.requestedPallets}</Text>}
                    {production?.netWeightGrams != null && <Text style={styles.detail}>{t("quote.production.netWeight")}: {production.netWeightGrams} g · {t("quote.production.totalWeight")}: {(production.netWeightGrams * line.totalUnits / 1000).toLocaleString(numberLocale(i18n.language), { maximumFractionDigits: 6 })} kg</Text>}
                    {(Object.keys(materials) as (keyof typeof materials)[]).map(level => <MaterialTable key={level} title={t(`quote.production.levels.${level}`)} rows={materials[level]} />)}
                    <LineSupply line={line} />
                </View>
            })}
            <Text style={styles.footer} fixed render={({ pageNumber, totalPages }) => `${pageNumber} / ${totalPages}`} />
        </Page>
        <Page size="LETTER" style={styles.page}>
            <Text style={styles.title}>{t("quote.production.consolidated")}</Text>
            <Text style={styles.detail}>{t("quote.production.order")}: {orderId}</Text>
            <MaterialTable title={t("quote.production.materialsTotal")} rows={consolidateProductionMaterials(lines, i18n.language)} />
            <ConsolidatedSupplyTable {...consolidateProductionSupply(lines)} />
            <Text style={styles.footer} fixed render={({ pageNumber, totalPages }) => `${pageNumber} / ${totalPages}`} />
        </Page>
    </Document>
}
