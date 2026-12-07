import { useTranslation } from "react-i18next"

export function CatalogQuoteContext({ category, subCategory }: Readonly<{ category?: { displayName: string }; subCategory?: { displayName: string } }>) {
    const { t } = useTranslation()
    if (!category) return null
    return <nav aria-label={t("catalogQuote.context")} className="mb-4 text-sm text-ink-600"><ol className="flex flex-wrap items-center gap-2"><li>{category.displayName}</li>{subCategory && <><li aria-hidden="true" className="text-ink-400">/</li><li className="text-brand-700">{subCategory.displayName}</li></>}</ol></nav>
}
