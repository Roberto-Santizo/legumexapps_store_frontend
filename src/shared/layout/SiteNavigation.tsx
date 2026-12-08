import { useTranslation } from "react-i18next"
import { legumexAboutUrl, legumexContactUrl } from "@/shared/layout/legumexSiteLinks"

type SiteNavItem = { url: string; labelKey: string }

type SiteNavigationOrientation = "horizontal" | "vertical"
type SiteNavigationTone = "light" | "dark"

type SiteNavigationProps = {
    orientation?: SiteNavigationOrientation
    tone?: SiteNavigationTone
    onLinkClick?: () => void
}

export function SiteNavigation({ orientation = "horizontal", tone = "light", onLinkClick }: Readonly<SiteNavigationProps>) {
    const { t, i18n } = useTranslation()
    const language = i18n.resolvedLanguage ?? i18n.language
    const siteNavItems: SiteNavItem[] = [
        { url: legumexAboutUrl(language), labelKey: "site.nav.about" },
        { url: legumexContactUrl(language), labelKey: "site.nav.contact" },
    ]

    const horizontalClass =
        tone === "dark"
            ? "text-sm font-medium text-white/75 transition hover:text-white"
            : "text-sm font-medium text-ink-600 transition hover:text-ink-900"
    const verticalClass = "rounded-[10px] px-3 py-2.5 text-sm font-medium text-ink-600 transition hover:bg-canvas"
    const itemClassName = orientation === "horizontal" ? horizontalClass : verticalClass

    return (
        <nav className={orientation === "horizontal" ? "flex items-center gap-8" : "flex flex-col gap-1"}>
            {siteNavItems.map((item) => (
                <a
                    key={item.url}
                    href={item.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={onLinkClick}
                    className={itemClassName}
                >
                    {t(item.labelKey)}
                </a>
            ))}
        </nav>
    )
}
