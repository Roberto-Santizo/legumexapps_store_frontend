const LEGUMEX_SITE_URL = "https://agroindustrialegumex.com"

function siteLanguage(language: string | undefined): "es" | "en" {
    return language?.toLowerCase().startsWith("en") ? "en" : "es"
}

export function legumexAboutUrl(language: string | undefined): string {
    return `${LEGUMEX_SITE_URL}/?lang=${siteLanguage(language)}#nosotros`
}

export function legumexContactUrl(language: string | undefined): string {
    return `${LEGUMEX_SITE_URL}/contacto.php?lang=${siteLanguage(language)}`
}
