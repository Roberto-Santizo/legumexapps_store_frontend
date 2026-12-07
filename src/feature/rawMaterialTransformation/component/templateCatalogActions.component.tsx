import { useTranslation } from "react-i18next"
import { usePermission } from "@/shared/auth/usePermission"
import { Button } from "@/shared/component/button.component"

export function TemplateCatalogActions({ onRefresh, isRefreshing = false }: Readonly<{ onRefresh: () => void; isRefreshing?: boolean }>) {
    const { t } = useTranslation()
    const { hasPermission } = usePermission()
    return <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
        {hasPermission("laborTemplates:create") && <a href="/admin/labor-templates/create" target="_blank" rel="noreferrer"
            className="inline-flex min-h-control max-w-full items-center rounded-control px-2 font-medium underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus">{t("laborTemplate.createInNewTab")}</a>}
        <Button type="button" variant="secondary" disabled={isRefreshing} onClick={onRefresh}>{t("common.refreshList")}</Button>
    </div>
}
