import { useTranslation } from "react-i18next"
import { useQuery } from "@tanstack/react-query"
import { History } from "lucide-react"
import { getTransformationRevisionsAPI } from "@/feature/rawMaterialTransformation/api/rawMaterialTransformation.api"
import { formatUsdPerPound } from "@/feature/rawMaterialTransformation/constant/rawMaterialTransformation.constant"
import { SectionHeading } from "@/feature/rawMaterialTransformation/component/transformationGeneralSection.component"
import { Card } from "@/shared/component/card.component"
import { Table, TableBody, TableContainer, TableHead, TableRow, Td, Th } from "@/shared/component/table.component"
import { formatDateTime } from "@/shared/format/date"
import { numberLocale } from "@/shared/format/number"

// Historial de costos: cada guardado o recálculo con su motivo, autor y costo de catálogo anterior → nuevo.
export function TransformationHistory({ transformationId }: Readonly<{ transformationId: number }>) {
    const { t, i18n } = useTranslation()
    const history = useQuery({ queryKey: ["rawMaterialTransformations", "revisions", transformationId], queryFn: () => getTransformationRevisionsAPI(transformationId), retry: false })
    const rows = history.data ?? []
    return <Card>
        <SectionHeading icon={<History size={20} />} title={t("rawMaterialTransformation.history.title")} />
        {history.isLoading ? <p className="text-sm text-ink-600">{t("common.loading")}</p>
            : history.isError ? <p role="alert" className="text-sm text-danger">{t("common.loadError")}</p>
            : rows.length === 0 ? <p className="text-sm text-ink-600">{t("rawMaterialTransformation.history.empty")}</p>
            : <TableContainer>
                <Table>
                    <TableHead>
                        <TableRow>
                            <Th>{t("rawMaterialTransformation.history.revision")}</Th>
                            <Th>{t("rawMaterialTransformation.history.savedAt")}</Th>
                            <Th>{t("rawMaterialTransformation.history.reason")}</Th>
                            <Th>{t("rawMaterialTransformation.history.user")}</Th>
                            <Th>{t("rawMaterialTransformation.history.catalogCost")}</Th>
                        </TableRow>
                    </TableHead>
                    <TableBody>
                        {rows.map(row => <TableRow key={row.revision}>
                            <Td><span className="tabular-nums">{row.revision.toLocaleString(numberLocale(i18n.language))}</span></Td>
                            <Td>{formatDateTime(row.savedAt, numberLocale(i18n.language))}</Td>
                            <Td><span className="block font-medium text-ink-900">{t(`rawMaterialTransformation.history.trigger.${row.trigger}`)}</span>
                                <span className="block text-xs text-ink-600">{row.reason}</span></Td>
                            <Td>{row.createdByName ?? "—"}</Td>
                            <Td><span className="tabular-nums">{row.previousCatalogCostPerPound == null
                                ? formatUsdPerPound(row.catalogCostPerPound, 4)
                                : `${formatUsdPerPound(row.previousCatalogCostPerPound, 4)} → ${formatUsdPerPound(row.catalogCostPerPound, 4)}`}</span></Td>
                        </TableRow>)}
                    </TableBody>
                </Table>
            </TableContainer>}
    </Card>
}
