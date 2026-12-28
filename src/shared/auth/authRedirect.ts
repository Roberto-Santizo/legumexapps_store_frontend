export type AuthRoot = "/admin" | "/solicitud"

export function safeAuthRedirect(value: unknown, root: AuthRoot): string | undefined {
    // A propósito: se rechazan la barra invertida y los caracteres de control (U+0000–U+001F, U+007F) para que una
    // ruta de regreso no pueda disfrazar un salto a otro sitio.
    // oxlint-disable-next-line no-control-regex
    if (typeof value !== "string" || !value.startsWith("/") || value.startsWith("//") || /[\\\u0000-\u001f\u007f]/.test(value)) return undefined
    try {
        const url = new URL(value, "https://internal.invalid")
        if (url.origin !== "https://internal.invalid" || (url.pathname !== root && !url.pathname.startsWith(`${root}/`)) || url.pathname === "/admin/login") return undefined
        return url.pathname + url.search + url.hash
    } catch { return undefined }
}

export function authLoginUrl(loginPath: string, root: AuthRoot, from: string): string {
    const redirect = safeAuthRedirect(from, root)
    return redirect ? `${loginPath}?redirect=${encodeURIComponent(redirect)}` : loginPath
}

export function loginReturnPath(search: string, from: unknown, root: AuthRoot): string {
    const queryRedirect = safeAuthRedirect(new URLSearchParams(search).get("redirect"), root)
    if (queryRedirect) return queryRedirect
    if (from && typeof from === "object" && "pathname" in from && typeof from.pathname === "string") {
        const location = from as { pathname: string; search?: unknown; hash?: unknown }
        const path = location.pathname + (typeof location.search === "string" ? location.search : "") + (typeof location.hash === "string" ? location.hash : "")
        return safeAuthRedirect(path, root) ?? root
    }
    return root
}
