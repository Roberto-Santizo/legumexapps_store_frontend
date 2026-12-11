import { useTranslation } from "react-i18next"
import type { ProductSetupIssue } from "@/feature/product/schema/productSetup.schema"

// Lo que falta en un paso, en palabras del usuario (con el SKU cuando aplica a uno solo).
export function ProductSetupIssues({ issues }: Readonly<{ issues: ProductSetupIssue[] }>) {
    const { t } = useTranslation()
    if (!issues.length) return null
    return (
        <ul className="list-disc space-y-1 pl-5 text-sm text-ink-900">
            {issues.map((issue, index) => <li key={`${issue.code}-${issue.sku ?? ""}-${index}`}>
                {issue.sku && <span className="font-mono">{issue.sku}: </span>}
                {t(`productSetup.issues.${issue.code}`, { total: issue.total, totalPounds: issue.totalPounds, boxPounds: issue.boxPounds })}
            </li>)}
        </ul>
    )
}
