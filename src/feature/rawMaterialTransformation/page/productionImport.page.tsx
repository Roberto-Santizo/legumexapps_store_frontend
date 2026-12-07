import { Link } from "react-router-dom"
import { useTranslation } from "react-i18next"
import { ProductionImportPanel } from "@/feature/rawMaterialTransformation/component/productionImportPanel.component"
import { PageContainer } from "@/shared/component/pageContainer.component"

// Pasos del libro Producción en el orden del flujo, con la pantalla donde se revisa (y se corrige) cada uno.
const STEPS = [
    { key: "sources", url: "/admin/raw-material-sources" },
    { key: "capacities", url: "/admin/line-capacities" },
    { key: "routes", url: "/admin/production-parameters" },
    { key: "costs", url: "/admin/raw-material-transformations" },
] as const

export function ProductionImportPage() {
    const { t } = useTranslation()
    return <PageContainer wide>
        <div className="mb-6"><h1 className="text-2xl font-semibold text-ink-900">{t("productionImport.title")}</h1><p className="mt-2 max-w-3xl text-sm text-ink-600">{t("productionImport.description")}</p></div>
        <section className="mb-6 rounded-panel border border-line bg-surface p-4 sm:p-5">
            <h2 className="text-base font-semibold text-ink-900">{t("productionImport.stepsTitle")}</h2>
            <p className="mt-1 text-sm text-ink-600">{t("productionImport.prerequisites")} <Link className="font-medium text-ink-900 underline underline-offset-4" to="/admin/labor-templates">{t("laborTemplate.title")}</Link> · <Link className="font-medium text-ink-900 underline underline-offset-4" to="/admin/production-parameters/exchange-rate">{t("productionImport.exchangeRate")}</Link></p>
            <ol className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-4">{STEPS.map((step, index) => <li key={step.key} className="rounded-control border border-line bg-canvas p-3">
                <p className="flex items-center gap-2 font-semibold text-ink-900"><span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-50 text-xs text-brand-800">{index + 1}</span>{t(`productionImport.steps.${step.key}.title`)}</p>
                <p className="mt-2 text-sm text-ink-600">{t(`productionImport.steps.${step.key}.help`)}</p>
                <Link className="mt-2 inline-flex min-h-11 items-center text-sm font-medium text-ink-900 underline underline-offset-4" to={step.url}>{t("productionImport.review")}</Link>
            </li>)}</ol>
        </section>
        <ProductionImportPanel />
    </PageContainer>
}
