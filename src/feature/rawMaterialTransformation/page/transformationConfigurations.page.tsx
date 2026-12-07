import { Link } from "react-router-dom"
import { useTranslation } from "react-i18next"
import { OperationSettingsNavigation } from "@/feature/rawMaterialTransformation/component/operationSettingsNavigation.component"
import { OperationConfigurationTable } from "@/feature/rawMaterialTransformation/component/operationConfigurationTable.component"
import { OPERATION_SETTINGS_PATH } from "@/feature/rawMaterialTransformation/constant/transformationOperation.constant"
import { usePermission } from "@/shared/auth/usePermission"
import { PageContainer } from "@/shared/component/pageContainer.component"
import { Card } from "@/shared/component/card.component"
import { buttonClassName } from "@/shared/utils/buttonClassName"

export function TransformationConfigurationsPage() {
    const { t } = useTranslation()
    const { hasPermission } = usePermission()
    return <PageContainer wide>
        <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
            <div><h1 className="text-2xl font-semibold text-ink-900">{t("transformationOperation.settingsTitle")}</h1><p className="mt-2 max-w-3xl text-sm text-ink-600">{t("transformationOperation.settingsHint")}</p></div>
            {hasPermission("transformationSettings:create") && <Link to={`${OPERATION_SETTINGS_PATH}/create`} className={buttonClassName("primary")}>{t("transformationOperation.create")}</Link>}
        </div>
        <OperationSettingsNavigation showParameters={false} />
        <Card><OperationConfigurationTable /></Card>
    </PageContainer>
}
