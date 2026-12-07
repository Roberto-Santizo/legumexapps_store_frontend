import { useQuery } from "@tanstack/react-query"
import { useTranslation } from "react-i18next"
import { getOperationRateAPI } from "@/feature/rawMaterialTransformation/api/transformationConfiguration.api"
import { OperationRateEditor } from "@/feature/rawMaterialTransformation/component/operationRateEditor.component"
import { OperationSettingsNavigation } from "@/feature/rawMaterialTransformation/component/operationSettingsNavigation.component"
import { usePermission } from "@/shared/auth/usePermission"
import { PageContainer } from "@/shared/component/pageContainer.component"
import { Card } from "@/shared/component/card.component"

export function TransformationExchangeRatePage() {
    const { t } = useTranslation()
    const { hasPermission } = usePermission()
    const rate = useQuery({ queryKey: ["operationRate"], queryFn: getOperationRateAPI, retry: false })
    return <PageContainer wide>
        <h1 className="mb-6 text-2xl font-semibold text-ink-900">{t("transformationOperation.settingsTitle")}</h1>
        <OperationSettingsNavigation />
        {rate.isLoading && <p role="status">{t("common.loading")}</p>}
        {rate.isError && <p role="alert" className="text-danger">{t("common.loadError")}</p>}
        {rate.data !== undefined && <Card>{hasPermission("transformationSettings:edit") ? <OperationRateEditor key={rate.data?.revision ?? 0} rate={rate.data} />
            : <p className="text-sm text-ink-600">{rate.data ? `${t("transformationOperation.gtqPerUsd")}: ${rate.data.gtqPerUsd} · ${rate.data.rateDate} · ${rate.data.source}` : t("transformationOperation.missingRate")}</p>}</Card>}
    </PageContainer>
}
