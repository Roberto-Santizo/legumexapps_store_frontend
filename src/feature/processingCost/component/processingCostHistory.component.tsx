import { useTranslation } from "react-i18next"
import { useQuery } from "@tanstack/react-query"
import { getProcessingCostRevisionsAPI } from "../api/processingCost.api"
import type { ProcessingCostSnapshot } from "../schema/processingCost.schema"
import { revisionChanges, revisionValue } from "../util/processingCostHistory"
import { Card } from "@/shared/component/card.component"
import { Table, TableBody, TableContainer, TableHead, TableRow, Td, Th } from "@/shared/component/table.component"
import { formatDateTime } from "@/shared/format/date"

export function ProcessingCostHistory({ processingCostId }: Readonly<{ processingCostId: number }>) {
    const { t, i18n } = useTranslation()
    const history = useQuery({ queryKey: ["processingCostRevisions", processingCostId], queryFn: () => getProcessingCostRevisionsAPI(processingCostId), retry: false })
    const rows = history.data ?? []
    const amount = (snapshot: ProcessingCostSnapshot) => `${revisionValue(snapshot, i18n.language)}${snapshot.calculationType === "percentage" ? "" : ` / ${t(snapshot.calculationType === "per_pallet" ? "processingCost.table.unitPallet" : "processingCost.table.unitPound")}`}`
    const valueLabel = (field: string, value: unknown): string => {
        if (field === "isActive") return t(value ? "common.active" : "common.inactive")
        if (field === "costType") return t(`processingCost.form.costTypeOptions.${value}`)
        if (field === "calculationType") return t(`processingCost.form.calculationTypeOptions.${value}`)
        if (Array.isArray(value)) return value.map(item => `${item.language}: ${item.displayName}`).join("; ") || "—"
        return value == null || value === "" ? "—" : String(value)
    }
    return <Card>
        <h2 className="mb-4 text-lg font-semibold text-ink-900">{t("processingCost.history.title")}</h2>
        {history.isLoading ? <p className="text-sm text-ink-600">{t("common.loading")}</p>
            : history.isError ? <p role="alert" className="text-sm text-danger">{t("common.loadError")}</p>
            : rows.length === 0 ? <p className="text-sm text-ink-600">{t("processingCost.history.empty")}</p>
            : <><div className="hidden sm:block"><TableContainer><Table>
                <TableHead><TableRow>
                    {["revision", "date", "user", "value", "reason", "details"].map(key => <Th key={key}>{t(`processingCost.history.${key}`)}</Th>)}
                </TableRow></TableHead>
                <TableBody>{rows.map(row => <TableRow key={row.id}>
                    <Td>{row.revision}</Td>
                    <Td>{formatDateTime(row.createdAt, i18n.language)}</Td>
                    <Td>{row.createdBy.name || `#${row.createdById}`}</Td>
                    <Td><span className="whitespace-nowrap tabular-nums">{row.before ? amount(row.before) : "—"} → {amount(row.after)}</span></Td>
                    <Td><span className="block max-w-xs whitespace-normal break-words">{row.reason || t("processingCost.history.noReason")}</span></Td>
                    <Td>{!row.before ? t("processingCost.history.created") : revisionChanges(row.before, row.after).map(change => <p key={change.field} className="max-w-sm whitespace-normal break-words text-xs">
                        {t(change.field === "isActive" ? "common.status" : change.field === "translations" ? "processingCost.history.translations" : `processingCost.form.${change.field}`)}: {valueLabel(change.field, change.before)} → {valueLabel(change.field, change.after)}
                    </p>)}</Td>
                </TableRow>)}</TableBody>
            </Table></TableContainer></div>
                <div className="space-y-4 sm:hidden">{rows.map(row => <article key={row.id} className="rounded-control border border-line p-3 text-sm">
                    <p className="font-semibold text-ink-900">{t("processingCost.history.revision")} {row.revision}</p>
                    <p className="mt-1 text-xs text-ink-600">{formatDateTime(row.createdAt, i18n.language)} · {row.createdBy.name || `#${row.createdById}`}</p>
                    <p className="mt-3 text-xs text-ink-600">{t("processingCost.history.value")}</p>
                    <p className="mt-1 flex flex-wrap gap-x-2 tabular-nums text-ink-900">
                        <span>{row.before ? amount(row.before) : "—"}</span><span>→</span><span>{amount(row.after)}</span>
                    </p>
                    <p className="mt-3 break-words text-ink-900">{row.reason || t("processingCost.history.noReason")}</p>
                    {!row.before ? <p className="mt-2 text-xs text-ink-600">{t("processingCost.history.created")}</p> : revisionChanges(row.before, row.after).map(change => <p key={change.field} className="mt-2 break-words text-xs text-ink-600">
                        {t(change.field === "isActive" ? "common.status" : change.field === "translations" ? "processingCost.history.translations" : `processingCost.form.${change.field}`)}: {valueLabel(change.field, change.before)} → {valueLabel(change.field, change.after)}
                    </p>)}
                </article>)}</div>
            </>}
    </Card>
}
