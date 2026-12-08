import { useTranslation } from "react-i18next"
import { Leaf } from "lucide-react"
import { SiteContainer } from "@/shared/component/siteContainer.component"
import { FooterLinkColumn } from "@/shared/layout/FooterLinkColumn"
import { FooterNewsletterForm } from "@/shared/layout/FooterNewsletterForm"
import { LegumexLogo } from "@/shared/component/legumexLogo.component"
import { legumexAboutUrl, legumexContactUrl } from "@/shared/layout/legumexSiteLinks"

export function SiteFooter() {
    const { t, i18n } = useTranslation()
    const language = i18n.resolvedLanguage ?? i18n.language
    const currentYear = new Date().getFullYear()

    const catalogLinks = [
        { label: t("site.footer.catalog.fresh") },
        { label: t("site.footer.catalog.iqf") },
        { label: t("site.footer.catalog.compare") },
    ]
    const companyLinks = [
        { label: t("site.footer.company.aboutUs"), url: legumexAboutUrl(language), external: true },
        { label: t("site.footer.company.quality") },
        { label: t("site.footer.company.blog") },
    ]
    const supportLinks = [
        { label: t("site.footer.support.contact"), url: legumexContactUrl(language), external: true },
        { label: t("site.footer.support.request") },
        { label: t("site.footer.support.technicalSheets") },
    ]

    return (
        <footer className="relative overflow-hidden border-t border-brand-300/30 bg-brand-900 pt-16 pb-8 text-landing-cream">
            <Leaf className="pointer-events-none absolute -right-8 -bottom-8 rotate-12 text-landing-cream/5" size={220} strokeWidth={1} />

            <SiteContainer className="relative">
                <div className="grid grid-cols-2 gap-10 sm:grid-cols-4">
                    <div className="col-span-2 sm:col-span-4 lg:col-span-1">
                        <LegumexLogo tone="light" size="lg" />
                        <p className="mt-3 max-w-xs text-sm text-landing-cream/70">{t("site.footer.tagline")}</p>
                    </div>

                    <FooterLinkColumn title={t("site.footer.catalog.title")} links={catalogLinks} />
                    <FooterLinkColumn title={t("site.footer.company.title")} links={companyLinks} />
                    <FooterLinkColumn title={t("site.footer.support.title")} links={supportLinks} />
                </div>

                <div className="mt-12 flex flex-col gap-6 border-t border-brand-300/30 pt-8 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                        <h3 className="font-mono text-xs uppercase tracking-[0.06em] text-landing-cream/60">
                            {t("site.footer.newsletter.title")}
                        </h3>
                        <div className="mt-3">
                            <FooterNewsletterForm />
                        </div>
                    </div>

                    <div className="flex flex-col items-start gap-4 sm:items-end">
                    </div>
                </div>

                <p className="mt-8 text-xs text-landing-cream/75">
                    {t("site.footer.copyright", { year: currentYear })}
                </p>
            </SiteContainer>
        </footer>
    )
}
