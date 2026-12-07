import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom"
import { useTranslation } from "react-i18next"
import { useQuery } from "@tanstack/react-query"
import { getOperationConfigurationAPI, getOperationMaintenanceOptionsAPI } from "@/feature/rawMaterialTransformation/api/transformationConfiguration.api"
import { OperationConfigurationEditor } from "@/feature/rawMaterialTransformation/component/operationConfigurationEditor.component"
import { operationSettingsReturnTo } from "@/feature/rawMaterialTransformation/util/transformationOperation"
import { PageContainer } from "@/shared/component/pageContainer.component"
import { Card } from "@/shared/component/card.component"
import { buttonClassName } from "@/shared/utils/buttonClassName"

import { copyOperationConfiguration } from "../util/productionCopies"

export function EditTransformationConfigurationPage() {
    const { t } = useTranslation()
    const navigate = useNavigate()
    const idText = useParams().configurationId
    const configurationId = Number(idText)
    const [params] = useSearchParams()
    const from = !idText && params.has("from") ? Number(params.get("from")) : undefined
    const copied = useQuery({ queryKey: ["operationConfigurations", "detail", from], queryFn: () => getOperationConfigurationAPI(from!), enabled: from !== undefined, retry: false })
    const returnTo = operationSettingsReturnTo(params.get("returnTo"))
    const existing = useQuery({ queryKey: ["operationConfigurations", "detail", configurationId], queryFn: () => getOperationConfigurationAPI(configurationId), enabled: !!idText, retry: false })
    const options = useQuery({ queryKey: ["operationOptions", "maintenance"], queryFn: getOperationMaintenanceOptionsAPI, retry: false })
    const configuration = existing.data
    return <PageContainer wide><div className="mx-auto max-w-5xl space-y-5">
        <Link to={returnTo} className={buttonClassName("secondary")}>{t("transformationOperation.backToParameters")}</Link>
        <div><h1 className="text-2xl font-semibold text-ink-900">{t(idText ? "transformationOperation.updateVariables" : "transformationOperation.create")}</h1>
            <p className="mt-2 text-sm text-ink-600">{configuration ? `${configuration.targetCode} · ${configuration.targetName} — ${configuration.displayName}` : t("transformationOperation.settingsHint")}</p></div>
        {copied.data && <p role="status" className="break-words text-sm text-ink-600">{t("duplication.copying", { name: copied.data.displayName })}</p>}
        {(options.isLoading || (idText && existing.isLoading) || (from !== undefined && copied.isLoading)) && <p role="status">{t("common.loading")}</p>}
        {(options.isError || existing.isError || copied.isError) && <p role="alert" className="text-danger">{t("common.loadError")}</p>}
        {options.data && (!idText || configuration) && (from === undefined || copied.data) && <Card><OperationConfigurationEditor key={configuration ? `${configuration.id}-${configuration.revision}` : `new-${from ?? "blank"}`} initialValues={copied.data ? copyOperationConfiguration(copied.data, t("duplication.suffix")) : undefined}
            onRefreshTemplates={() => { void options.refetch() }} isRefreshingTemplates={options.isFetching} configuration={configuration} templates={options.data.templates} rate={options.data.rate} sourceCode={params.get("sourceCode") ?? ""} sourceName={params.get("sourceName") ?? ""}
            targetCode={params.get("targetCode") ?? ""} targetName={params.get("targetName") ?? ""}
            onSaved={() => navigate(returnTo)} onCancel={() => navigate(returnTo)} /></Card>}
    </div></PageContainer>
}
