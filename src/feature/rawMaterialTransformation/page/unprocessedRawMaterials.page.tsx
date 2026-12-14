import { Link } from "react-router-dom"
import { useTranslation } from "react-i18next"
import { SourceBulkUpdatePanel } from "@/feature/rawMaterialTransformation/component/sourceBulkUpdatePanel.component"
import { getUnprocessedRawMaterialsAPI } from "@/feature/rawMaterialTransformation/api/unprocessedRawMaterial.api"
import type { UnprocessedRawMaterial } from "@/feature/rawMaterialTransformation/schema/unprocessedRawMaterial.schema"
import { UNPROCESSED_RAW_MATERIALS_PATH } from "@/feature/rawMaterialTransformation/constant/unprocessedRawMaterial.constant"
import { formatSourceCost } from "@/feature/rawMaterialTransformation/util/formatSourceCost"
import { usePermission } from "@/shared/auth/usePermission"
import { Card } from "@/shared/component/card.component"
import { PageContainer } from "@/shared/component/pageContainer.component"
import { PaginatedAdminTable } from "@/shared/component/paginatedAdminTable.component"
import { formatDateTime } from "@/shared/format/date"
import { buttonClassName } from "@/shared/utils/buttonClassName"
import { numberLocale } from "@/shared/format/number"

export function UnprocessedRawMaterialsPage() {
    const { t, i18n } = useTranslation()
    const { hasPermission } = usePermission()
    return (
        <PageContainer wide>
            <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
                <div>
                    <h1 className="text-2xl font-semibold text-ink-900">{t("unprocessedRawMaterial.title")}</h1>
                    <p className="mt-2 max-w-3xl text-sm text-ink-600">{t("unprocessedRawMaterial.description")}</p>
                </div>
                {hasPermission("rawMaterialTransformations:create") && (
                    <Link to={`${UNPROCESSED_RAW_MATERIALS_PATH}/create`} className={buttonClassName("primary")}>{t("unprocessedRawMaterial.create")}</Link>
                )}
            </div>
            {hasPermission("rawMaterialTransformations:create") && hasPermission("rawMaterialTransformations:edit") && (
                <SourceBulkUpdatePanel />
            )}
            <Card>
                <PaginatedAdminTable<UnprocessedRawMaterial>
                    queryKey={["unprocessedRawMaterials", "paginated"]}
                    queryFn={({ page, search }) => getUnprocessedRawMaterialsAPI({ page, search })}
                    searchPlaceholder={t("unprocessedRawMaterial.search")}
                    emptyMessage={t("unprocessedRawMaterial.empty")}
                    columns={[
                        { key: "code", header: t("unprocessedRawMaterial.code"), render: row => <strong>{row.code}</strong> },
                        { key: "name", header: t("unprocessedRawMaterial.name"), render: row => row.displayName },
                        { key: "cost", header: t("unprocessedRawMaterial.cost"), render: row => formatSourceCost(row.costPerPound, i18n.language) },
                        { key: "yield", header: t("unprocessedRawMaterial.yield"), render: row => row.yieldPercentage == null
                            ? <span className="text-danger">{t("unprocessedRawMaterial.yieldNotSet")}</span>
                            : `${row.yieldPercentage.toLocaleString(numberLocale(i18n.language), { maximumFractionDigits: 4 })} %` },
                        { key: "usage", header: t("unprocessedRawMaterial.transformations"), render: row => row.transformationCount },
                        { key: "updated", header: t("unprocessedRawMaterial.updatedAt"), render: row => formatDateTime(row.updatedAt, i18n.language) },
                    ]}
                    renderActions={row => hasPermission("rawMaterialTransformations:edit") && (
                        <Link to={`${UNPROCESSED_RAW_MATERIALS_PATH}/${row.id}/edit`} className={buttonClassName("secondary")}>{t("common.edit")}</Link>
                    )}
                />
            </Card>
        </PageContainer>
    )
}
