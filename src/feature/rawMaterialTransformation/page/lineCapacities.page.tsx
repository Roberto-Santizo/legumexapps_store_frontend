import { Link, useSearchParams } from "react-router-dom"
import { useTranslation } from "react-i18next"
import { getLineCapacitiesAPI } from "@/feature/rawMaterialTransformation/api/lineCapacity.api"
import type { LineCapacity } from "@/feature/rawMaterialTransformation/schema/transformationOperation.schema"
import { LINE_CAPACITIES_PATH } from "@/feature/rawMaterialTransformation/constant/transformationOperation.constant"
import { OperationSettingsNavigation } from "@/feature/rawMaterialTransformation/component/operationSettingsNavigation.component"
import { RepackingCapacitySection } from "@/feature/rawMaterialTransformation/component/repackingCapacitySection.component"
import { LineCapacityImportPanel } from "@/feature/rawMaterialTransformation/component/lineCapacityImportPanel.component"
import { usePermission } from "@/shared/auth/usePermission"
import { Card } from "@/shared/component/card.component"
import { PageContainer } from "@/shared/component/pageContainer.component"
import { PaginatedAdminTable } from "@/shared/component/paginatedAdminTable.component"
import { buttonClassName } from "@/shared/utils/buttonClassName"
import { numberLocale } from "@/shared/format/number"

// Catálogo único de lb/h por línea (plantilla) + SKU de salida, como lo entrega planta. Las rutas solo eligen la
// línea de cada etapa; el rendimiento se toma de aquí con el SKU de salida de la ruta. El reempaque también lo usa.
export function LineCapacitiesPage() {
    const { t, i18n } = useTranslation()
    const { hasPermission } = usePermission()
    const [params, setParams] = useSearchParams()
    const skuCode = params.get("skuCode")?.trim().toUpperCase() ?? ""
    const amount = (value: number) => value.toLocaleString(numberLocale(i18n.language), { maximumFractionDigits: 4 })
    return <PageContainer wide>
        <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
            <div><h1 className="text-2xl font-semibold text-ink-900">{t("lineCapacity.title")}</h1><p className="mt-2 max-w-3xl text-sm text-ink-600">{t("lineCapacity.description")}</p></div>
            {hasPermission("transformationSettings:create") && <Link to={`${LINE_CAPACITIES_PATH}/create${skuCode ? `?skuCode=${encodeURIComponent(skuCode)}` : ""}`} className={buttonClassName("primary")}>{t("lineCapacity.create")}</Link>}
        </div>
        <OperationSettingsNavigation />
        {(hasPermission("transformationSettings:create") && hasPermission("transformationSettings:edit")) && <div className="mb-6"><LineCapacityImportPanel /></div>}
        {skuCode && <p className="mb-4 flex flex-wrap items-center gap-3 text-sm text-ink-900">{t("lineCapacity.filteredBy", { code: skuCode })}
            <button type="button" className="min-h-11 font-medium underline" onClick={() => setParams({})}>{t("lineCapacity.clearFilter")}</button></p>}
        <Card>
            <PaginatedAdminTable<LineCapacity>
                queryKey={["lineCapacities", "paginated", skuCode]}
                queryFn={({ page, search }) => getLineCapacitiesAPI({ page, search, skuCode })}
                searchPlaceholder={t("lineCapacity.search")}
                emptyMessage={t("lineCapacity.empty")}
                columns={[
                    { key: "template", header: t("lineCapacity.template"), render: row => <><strong>{row.template.lineCode || row.template.code}</strong> · {row.template.shift}<span className="block text-xs text-ink-600">{row.template.lineName} · {row.template.code}</span></> },
                    { key: "sku", header: t("lineCapacity.sku"), render: row => <><strong>{row.skuCode}</strong><span className="block text-xs text-ink-600">{row.skuName ?? t("lineCapacity.skuNotFound")}{row.skuKind && ` · ${t(`lineCapacity.skuKinds.${row.skuKind}`)}`}</span></> },
                    { key: "capacity", header: t("lineCapacity.capacity"), render: row => <span className="tabular-nums font-semibold">{amount(row.capacityLbPerHour)}</span> },
                    { key: "primary", header: t("lineCapacity.primary"), render: row => row.isPrimary ? t("lineCapacity.primaryYes") : "—" },
                    { key: "usage", header: t("lineCapacity.transformations"), render: row => row.transformationCount },
                    { key: "status", header: t("lineCapacity.status"), render: row => row.isActive ? t("lineCapacity.active") : <span className="text-ink-600">{t("lineCapacity.inactive")}</span> },
                ]}
                renderActions={row => hasPermission("transformationSettings:edit") && <Link to={`${LINE_CAPACITIES_PATH}/${row.id}/edit`} className={buttonClassName("secondary")}>{t("common.edit")}</Link>}
            />
        </Card>
        <RepackingCapacitySection />
    </PageContainer>
}
