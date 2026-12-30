import { Link } from "react-router-dom"
import { useTranslation } from "react-i18next"
import { LineCapacityImportPanel } from "@/feature/rawMaterialTransformation/component/lineCapacityImportPanel.component"
import { SourceBulkUpdatePanel } from "@/feature/rawMaterialTransformation/component/sourceBulkUpdatePanel.component"
import { TransformationImportPanel } from "@/feature/rawMaterialTransformation/component/transformationImportPanel.component"
import { EXCHANGE_RATE_PATH, LINE_CAPACITIES_PATH } from "@/feature/rawMaterialTransformation/constant/transformationOperation.constant"
import { UNPROCESSED_RAW_MATERIALS_PATH } from "@/feature/rawMaterialTransformation/constant/unprocessedRawMaterial.constant"
import { usePermission } from "@/shared/auth/usePermission"
import { PageContainer } from "@/shared/component/pageContainer.component"

const linkClassName = "font-medium text-ink-900 underline underline-offset-4"
const SOURCES = ["rawMaterialTransformations:create", "rawMaterialTransformations:edit"]
const CAPACITIES = ["transformationSettings:create", "transformationSettings:edit"]

// Carga de Producción: tres pasos en orden, cada uno con su propio Excel. Transformaciones crea y actualiza la ruta de cada
// producto junto con su transformación, así que pide los permisos de los otros dos pasos.
const STEPS = [
    { key: "sources", permissions: SOURCES, Panel: SourceBulkUpdatePanel },
    { key: "capacities", permissions: CAPACITIES, Panel: LineCapacityImportPanel },
    { key: "transformations", permissions: [...CAPACITIES, ...SOURCES], Panel: TransformationImportPanel },
] as const

export function ProductionImportPage() {
    const { t } = useTranslation()
    const { hasPermission } = usePermission()
    return <PageContainer wide>
        <div className="mb-6"><h1 className="text-2xl font-semibold text-ink-900">{t("productionImport.title")}</h1><p className="mt-2 max-w-3xl text-sm text-ink-600">{t("productionImport.description")}</p></div>
        <div className="mb-6 space-y-1 text-sm text-ink-600">
            <p>{t("productionImport.prerequisites")} <Link className={linkClassName} to="/admin/labor-templates">{t("laborTemplate.title")}</Link> · <Link className={linkClassName} to={EXCHANGE_RATE_PATH}>{t("productionImport.exchangeRate")}</Link></p>
            <p>{t("productionImport.reviewAfter")} <Link className={linkClassName} to={UNPROCESSED_RAW_MATERIALS_PATH}>{t("unprocessedRawMaterial.title")}</Link> · <Link className={linkClassName} to={LINE_CAPACITIES_PATH}>{t("lineCapacity.title")}</Link> · <Link className={linkClassName} to="/admin/raw-material-transformations">{t("rawMaterialTransformation.navTitle")}</Link></p>
        </div>
        {STEPS.map(({ key, permissions, Panel }, index) => {
            const heading = { step: index + 1, title: t(`productionImport.steps.${key}.title`), subtitle: t(`productionImport.steps.${key}.help`), storageKey: `legumex.productionImport.${key}` }
            if (permissions.every(permission => hasPermission(permission))) return <Panel key={key} heading={heading} />
            return <section key={key} className="mb-6 flex items-center gap-3 rounded-panel border border-line bg-surface px-4 py-4 sm:px-5">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-control bg-canvas text-base font-semibold tabular-nums text-ink-600">{heading.step}</span>
                <span className="min-w-0 flex-1"><span className="block text-base font-semibold text-ink-900">{heading.title}</span><span className="block text-sm text-ink-600">{t("productionImport.noPermission")}</span></span>
            </section>
        })}
    </PageContainer>
}
