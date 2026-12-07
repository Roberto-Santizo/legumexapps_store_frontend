import { useTranslation } from "react-i18next"
import { getProcessingCostsPaginatedAPI } from "@/feature/processingCost/api/processingCost.api"
import type { ProcessingCostResponse } from "@/feature/processingCost/schema/processingCost.schema"
import { PaginatedAdminTable } from "@/shared/component/paginatedAdminTable.component"
import { EditLink } from "@/shared/component/editLink.component"
import { formatUnitCost } from "@/shared/format/currency"
import { formatDateTime } from "@/shared/format/date"

export function ProcessingCostTable() {
    const { t, i18n } = useTranslation()

    const unitCost = (processingCost: ProcessingCostResponse) =>
        processingCost.calculationType === "percentage"
            ? `${processingCost.value}%`
            : processingCost.currency === "GTQ"
                ? t(processingCost.calculationType === "per_pallet" ? "processingCost.table.gtqPerPallet" : "processingCost.table.gtqPerPound", { value: processingCost.valueGtq ?? processingCost.value })
                : formatUnitCost(processingCost.value)

    return (
        <PaginatedAdminTable<ProcessingCostResponse>
            queryKey={["processingCosts", "paginated"]}
            queryFn={(params) => getProcessingCostsPaginatedAPI({ ...params, includeInactive: true })}
            searchPlaceholder={t("processingCost.table.searchPlaceholder")}
            emptyMessage={t("processingCost.table.empty")}
            renderActions={(processingCost) => (
                <EditLink to={`/admin/processing-costs/${processingCost.id}/edit`} permission="processingCosts:edit" />
            )}
            columns={[
                { key: "code", header: t("processingCost.form.code"), render: (processingCost) => processingCost.code ?? "—" },
                { key: "displayName", header: t("processingCost.form.displayName"), render: (processingCost) => processingCost.displayName },
                {
                    key: "costType",
                    header: t("processingCost.form.costType"),
                    render: (processingCost) => t(`processingCost.form.costTypeOptions.${processingCost.costType}`),
                },
                { key: "value", header: t("processingCost.table.unitCost"), render: unitCost },
                {
                    key: "unit",
                    header: t("processingCost.table.unit"),
                    render: (processingCost) => t(processingCost.calculationType === "percentage" ? "processingCost.table.unitPercentage" : processingCost.calculationType === "per_pallet" ? "processingCost.table.unitPallet" : "processingCost.table.unitPound"),
                },
                { key: "isActive", header: t("common.status"), render: (processingCost) => t(processingCost.isActive ? "common.active" : "common.inactive") },
                {
                    key: "updatedAt",
                    header: t("common.updatedAt"),
                    render: (processingCost) => formatDateTime(processingCost.updatedAt, i18n.language),
                },
            ]}
        />
    )
}
