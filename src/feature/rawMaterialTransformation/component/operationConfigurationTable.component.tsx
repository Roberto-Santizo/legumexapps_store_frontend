import { Link } from "react-router-dom"
import { keepPreviousData, useQuery } from "@tanstack/react-query"
import { useTranslation } from "react-i18next"
import { getOperationConfigurationsPaginatedAPI } from "@/feature/rawMaterialTransformation/api/transformationConfiguration.api"
import { conversionFollowsYield, conversionIsDerived } from "@/feature/rawMaterialTransformation/schema/transformationOperation.schema"
import type { OperationConfiguration } from "@/feature/rawMaterialTransformation/schema/transformationOperation.schema"
import { OPERATION_SETTINGS_PATH } from "@/feature/rawMaterialTransformation/constant/transformationOperation.constant"
import { useOperationConfigurationSearch } from "@/feature/rawMaterialTransformation/hook/useOperationConfigurationSearch"
import { usePermission } from "@/shared/auth/usePermission"
import { Input } from "@/shared/component/input.component"
import { PaginationComponent } from "@/shared/component/pagination.component"
import { Table, TableBody, TableContainer, TableEmpty, TableHead, TableRow, Td, Th } from "@/shared/component/table.component"
import { buttonClassName } from "@/shared/utils/buttonClassName"
import { numberLocale } from "@/shared/format/number"

export function OperationConfigurationTable() {
    const { t, i18n } = useTranslation()
    const { hasPermission } = usePermission()
    const { page, search, searchInput, setSearchInput, setPage, queryString } = useOperationConfigurationSearch()
    const query = useQuery({ queryKey: ["operationConfigurations", "paginated", page, search], queryFn: () => getOperationConfigurationsPaginatedAPI({ page, search }), placeholderData: keepPreviousData, retry: false })
    const returnTo = `${OPERATION_SETTINGS_PATH}${queryString ? `?${queryString}` : ""}`
    const rows = query.data?.data ?? []
    const renderStages = (row: OperationConfiguration) => <details><summary className="cursor-pointer py-2 text-sm">{t("transformationOperation.stageCount", { count: row.stages.length })}</summary><ul className="mt-2 space-y-2 text-xs">{row.stages.map(stage => <li key={stage.stage}>{t(`transformationOperation.stages.${stage.stage}`)}: {stage.capacityLbPerHour === null || stage.inputState === null
    ? <span className="text-danger">{t("lineCapacity.missingShort")}</span>
    : <>{stage.capacityLbPerHour.toLocaleString(numberLocale(i18n.language))} lb/h · {conversionFollowsYield(stage.inputState) ? t("transformationOperation.yieldShort") : conversionIsDerived(stage.inputState, row.targetState) ? "100" : stage.conversionPercentage}{conversionFollowsYield(stage.inputState) ? "" : "%"}</>}</li>)}</ul></details>
    const renderAction = (row: OperationConfiguration) => <div className="flex flex-col gap-2">{hasPermission("transformationSettings:edit") && <Link to={`${OPERATION_SETTINGS_PATH}/${row.id}/edit?returnTo=${encodeURIComponent(returnTo)}`} className={buttonClassName("secondary", "w-full whitespace-normal text-center")}>{t("transformationOperation.updateVariables")}</Link>}{hasPermission("transformationSettings:create") && <Link to={`${OPERATION_SETTINGS_PATH}/create?from=${row.id}`} className={buttonClassName("secondary", "w-full whitespace-normal text-center")}>{t("duplication.action")}</Link>}</div>
    return <div className="space-y-4">
        <label htmlFor="operation-product-search" className="block text-sm font-medium text-ink-900">{t("transformationOperation.findProduct")}</label>
        <Input id="operation-product-search" type="search" maxLength={120} placeholder={t("transformationOperation.search")} value={searchInput} onChange={event => setSearchInput(event.target.value)} />
        {query.isError && <p role="alert" className="text-danger">{t("common.loadError")}</p>}
        {query.isFetching && <p role="status" className="text-sm text-ink-600">{t("common.loading")}</p>}
        {!query.isError && <>
        <ul className="space-y-3 md:hidden">{rows.map(row => <li key={row.id} className="space-y-2 rounded-control border border-line p-4">
            <h2 className="break-words font-semibold text-ink-900">{row.targetCode} · {row.targetName}</h2>
            <p className="break-words text-sm text-ink-600">{row.sourceCode} · {row.sourceName}</p>
            <p className="break-words text-sm text-ink-900">{row.displayName} · {t("transformationOperation.revision", { value: row.revision })}</p>
            <p className="text-xs text-ink-600">{t(`transformationOperation.states.${row.targetState}`)} · {t(row.isActive ? "common.active" : "common.inactive")}</p>
            {renderStages(row)}{renderAction(row)}
        </li>)}</ul>
        <div className="hidden md:block"><TableContainer><Table style={{ minWidth: 0, tableLayout: "fixed" }}>
        <colgroup><col style={{ width: "34%" }} /><col style={{ width: "26%" }} /><col style={{ width: "18%" }} /><col style={{ width: "22%" }} /></colgroup>
        <TableHead><TableRow>
            {(["tableProduct", "tableConfiguration", "tableStages"] as const).map(column => <Th key={column}>{t(`transformationOperation.${column}`)}</Th>)}<Th>{t("common.actions")}</Th>
        </TableRow></TableHead><TableBody>
            {rows.map(row => <TableRow key={row.id}>
                <Td className="break-words align-top" style={{ whiteSpace: "normal" }}><strong className="block">{row.targetCode} · {row.targetName}</strong><span className="text-xs text-ink-600">{row.sourceCode} · {row.sourceName}</span></Td>
                <Td className="break-words align-top" style={{ whiteSpace: "normal" }}>{row.displayName}<span className="block text-xs text-ink-600">{t("transformationOperation.revision", { value: row.revision })} · {t(`transformationOperation.states.${row.targetState}`)} · {t(row.isActive ? "common.active" : "common.inactive")}</span></Td>
                <Td className="break-words align-top" style={{ whiteSpace: "normal" }}>{renderStages(row)}</Td>
                <Td className="align-top" style={{ whiteSpace: "normal" }}>{renderAction(row)}</Td>
            </TableRow>)}
            {!query.isFetching && rows.length === 0 && <TableEmpty message={t(search ? "transformationOperation.noProductsFound" : "transformationOperation.empty")} colSpan={4} />}
        </TableBody></Table></TableContainer></div>
        {!query.isFetching && rows.length === 0 && <p className="text-sm text-ink-600 md:hidden">{t(search ? "transformationOperation.noProductsFound" : "transformationOperation.empty")}</p>}
        <PaginationComponent currentPage={page} totalPages={query.data?.meta.totalPages ?? 1} onPageChange={setPage} />
        </>}
    </div>
}
