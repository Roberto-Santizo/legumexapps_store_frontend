const { test } = require("node:test")
const assert = require("node:assert/strict")
const fs = require("node:fs")
const path = require("node:path")
const vm = require("node:vm")
const ts = require("typescript")
const React = require("react")
const axios = require("axios")
const { QueryClient } = require("@tanstack/react-query")

function loader(overrides = {}) {
    const cache = new Map()
    function load(file) {
        file = path.resolve(file)
        if (cache.has(file)) return cache.get(file).exports
        const module = { exports: {} }; cache.set(file, module)
        const input = fs.readFileSync(file, "utf8").replaceAll("import.meta.env", '({ VITE_BASE_URL: "http://unused.invalid", DEV: false })')
        const source = ts.transpileModule(input, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } }).outputText
        function localRequire(name) {
            if (name in overrides) return overrides[name]
            if (name.startsWith("@/") || name.startsWith(".")) {
                const base = name.startsWith("@/") ? path.resolve("src", name.slice(2)) : path.resolve(path.dirname(file), name)
                return load([`${base}.ts`, `${base}.tsx`].find(candidate => fs.existsSync(candidate)))
            }
            return require(name)
        }
        vm.runInThisContext(`(function(require,module,exports){${source}\n})`, { filename: file })(localRequire, module, module.exports)
        return module.exports
    }
    return load
}
const all = tree => !tree || typeof tree !== "object" ? [] : [tree, ...[].concat(tree.props?.children ?? []).flat(Infinity).flatMap(all)]

function harness(kind, language = "es") {
    const messages = require(`../src/shared/i18n/locales/${language}/translation.json`)
    const t = key => key.split(".").reduce((value, part) => value?.[part], messages) ?? key
    const root = kind === "staff" ? "/admin" : "/solicitud", loginPath = kind === "staff" ? "/admin/login" : "/iniciar-sesion"
    const field = kind === "staff" ? "user" : "salesperson"
    let session = { token: "first-session", [field]: { id: 1, name: "First", username: "first", permissions: [] } }
    let cursor = 0, cleanup
    const slots = [], toasts = [], navigations = [], clears = [], calls = []
    const events = new EventTarget(), savedWindow = Object.getOwnPropertyDescriptor(global, "window")
    Object.defineProperty(global, "window", { configurable: true, value: events })
    const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false, gcTime: Infinity } } })
    const cancel = client.cancelQueries.bind(client), clear = client.clear.bind(client)
    client.cancelQueries = (...args) => { calls.push("cancel"); return cancel(...args) }
    client.clear = () => { calls.push("clear"); clear() }
    const useState = initial => { const index = cursor++; if (!(index in slots)) slots[index] = typeof initial === "function" ? initial() : initial; return [slots[index], value => { slots[index] = typeof value === "function" ? value(slots[index]) : value }] }
    const storage = kind === "staff"
        ? { readAuthSession: () => session, writeAuthSession: value => { session = value }, clearAuthSession: () => { session = null; clears.push(true); calls.push("logout") } }
        : { readSalespersonAuthSession: () => session, writeSalespersonAuthSession: value => { session = value }, clearSalespersonAuthSession: () => { session = null; clears.push(true); calls.push("logout") } }
    const location = { pathname: `${root}/probe`, search: "?page=2", hash: "#costs" }
    const load = loader({
        react: { ...React, useState, useRef: initial => useState(() => ({ current: initial }))[0], useCallback: fn => fn, useMemo: fn => fn(), useEffect: fn => { cleanup?.(); cleanup = fn() } },
        "@tanstack/react-query": { useQueryClient: () => client },
        "react-router-dom": { useNavigate: () => (to, options) => navigations.push([to, options]), useLocation: () => location },
        "react-i18next": { useTranslation: () => ({ t, i18n: { language } }) },
        "@/shared/i18n/i18n": { __esModule: true, default: { t, language } },
        sonner: { toast: { error: (message, options) => toasts.push({ message, options }) } },
        [kind === "staff" ? "@/shared/auth/authStorage" : "@/shared/auth/salesperson/salespersonAuthStorage"]: storage,
    })
    const api = load(`src/shared/api/${kind === "staff" ? "api" : "salespersonApi"}.ts`).default
    const providerPath = kind === "staff" ? "src/shared/auth/AuthContext.tsx" : "src/shared/auth/salesperson/SalespersonAuthContext.tsx"
    const Provider = load(providerPath)[kind === "staff" ? "AuthProvider" : "SalespersonAuthProvider"]
    const render = () => { cursor = 0; return Provider({ children: null }).props.value }
    const { handleApiError } = load("src/shared/api/handleApiError.ts")
    const { showErrorToast } = load("src/shared/i18n/showErrorToast.tsx")
    const { AuthSessionExpiredError } = load("src/shared/auth/authSessionExpiredError.ts")
    render()
    return { load, api, client, t, root, loginPath, field, location, toasts, navigations, clears, calls, render, handleApiError, showErrorToast, AuthSessionExpiredError,
        session: () => session,
        dispose() { cleanup?.(); clear(); if (savedWindow) Object.defineProperty(global, "window", savedWindow); else delete global.window },
    }
}
function rejectResponse(api, status, message) {
    api.defaults.adapter = async config => { throw new axios.AxiosError(message, "ERR_BAD_RESPONSE", config, {}, { config, status, statusText: "Error", headers: {}, data: { message } }) }
}

for (const kind of ["staff", "representative"]) for (const language of ["es", "en"]) test(`${kind} 401 (${language}): one toast, logout, cancel/clear, safe redirect; login rearms expiration`, async () => {
    const h = harness(kind, language)
    try {
        h.client.setQueryData(["private"], { owner: 1 })
        const pending = h.client.fetchQuery({ queryKey: ["pending"], queryFn: () => new Promise(() => {}) }).catch(error => error)
        rejectResponse(h.api, 401, "Unauthorized")
        for (let i = 0; i < 3; i++) {
            await assert.rejects(h.api.get("/private").catch(h.handleApiError), h.AuthSessionExpiredError)
            h.showErrorToast(new h.AuthSessionExpiredError("duplicate must not appear"))
        }
        assert.equal(h.render().isAuthenticated, false)
        assert.equal(h.session(), null)
        assert.equal(h.toasts.length, 1)
        assert.equal(h.toasts[0].message, h.t("auth.sessionExpired"))
        assert.equal(h.clears.length, 1)
        assert.deepEqual(h.calls, ["cancel", "clear", "logout"])
        assert.equal(h.client.getQueryCache().getAll().length, 0)
        assert.equal(h.client.getMutationCache().getAll().length, 0)
        assert.ok(await pending)
        assert.deepEqual(h.navigations, [[`${h.loginPath}?redirect=${encodeURIComponent(h.root + "/probe?page=2#costs")}`, { replace: true }]])
        h.render().login({ token: "renewed-session", [h.field]: { id: 2, name: "Next" } })
        assert.equal(h.render().isAuthenticated, true)
        await assert.rejects(h.api.get("/private"), h.AuthSessionExpiredError)
        assert.equal(h.toasts.length, 2)
        assert.equal(h.clears.length, 2)
    } finally { h.dispose() }
})

for (const kind of ["staff", "representative"]) for (const scenario of [401, 503, "network"]) test(`${kind}: mutation leaves pending and calls onError after ${scenario}`, async () => {
    const h = harness(kind)
    try {
        h.client.setQueryData(["private"], "retained unless expired")
        if (scenario === "network") h.api.defaults.adapter = async config => { throw new axios.AxiosError("Network Error", "ERR_NETWORK", config) }
        else rejectResponse(h.api, scenario, scenario === 503 ? "No se pudo comprobar el estado de tu cuenta. Intenta de nuevo." : "Unauthorized")
        let errors = 0
        const mutation = h.client.getMutationCache().build(h.client, { mutationFn: () => h.api.post("/save", {}).catch(h.handleApiError), onError: error => { errors++; h.showErrorToast(error) } })
        const promise = mutation.execute()
        assert.equal(mutation.state.status, "pending")
        await assert.rejects(promise)
        assert.equal(mutation.state.status, "error")
        assert.equal(errors, 1)
        assert.equal(h.toasts.length, 1)
        if (scenario === 401) assert.equal(h.client.getMutationCache().getAll().length, 0)
        else {
            assert.equal(h.render().isAuthenticated, true)
            assert.equal(h.clears.length, 0)
            assert.equal(h.navigations.length, 0)
            assert.equal(h.client.getQueryData(["private"]), "retained unless expired")
            if (scenario === 503) assert.equal(h.toasts[0].message, "No se pudo comprobar el estado de tu cuenta. Intenta de nuevo.")
        }
    } finally { h.dispose() }
})

for (const kind of ["staff", "representative"]) test(`${kind}: bad login credentials do not emit a session-expired notification`, async () => {
    const h = harness(kind)
    try {
        rejectResponse(h.api, 401, "Bad credentials")
        await assert.rejects(h.api.post(kind === "staff" ? "/login" : "/salesperson-login", {}), error => !(error instanceof h.AuthSessionExpiredError))
        assert.equal(h.render().isAuthenticated, true)
        assert.equal(h.clears.length, 0); assert.equal(h.toasts.length, 0)
    } finally { h.dispose() }
})

for (const kind of ["staff", "representative"]) for (const status of [200, 401]) test(`${kind}: a late ${status} from an older token cannot affect a new session`, async () => {
    const h = harness(kind)
    try {
        let release, enter
        const entered = new Promise(resolve => { enter = resolve })
        h.api.defaults.adapter = config => new Promise((resolve, reject) => {
            enter()
            release = () => status === 200 ? resolve({ config, data: { oldPrivateData: true }, status, statusText: "OK", headers: {} })
                : reject(new axios.AxiosError("Unauthorized", "ERR_BAD_RESPONSE", config, {}, { config, status, statusText: "Error", headers: {}, data: {} }))
        })
        const request = h.api.get("/private")
        await entered
        h.render().login({ token: "next-token", [h.field]: { id: 2, name: "Next" } })
        h.render()
        release()
        await assert.rejects(request, h.AuthSessionExpiredError)
        assert.equal(h.session().token, "next-token")
        assert.equal(h.clears.length, 0); assert.equal(h.toasts.length, 0)
    } finally { h.dispose() }
})

test("safe redirects preserve query/hash while rejecting external, wrong-area, login and normalized traversal targets", () => {
    const { safeAuthRedirect, loginReturnPath } = loader()("src/shared/auth/authRedirect.ts")
    assert.equal(safeAuthRedirect("/admin/products?page=2#sku", "/admin"), "/admin/products?page=2#sku")
    assert.equal(safeAuthRedirect("/solicitud/a-la-medida?client=2#costs", "/solicitud"), "/solicitud/a-la-medida?client=2#costs")
    for (const value of ["https://evil.invalid", "//evil.invalid", "javascript:alert(1)", "/administrator", "/solicitud", "/admin/../../evil", "/admin/%2e%2e/evil", "/admin/login", "/admin\\evil", "/admin\n/evil", null]) assert.equal(safeAuthRedirect(value, "/admin"), undefined, String(value))
    assert.equal(loginReturnPath("?redirect=https%3A%2F%2Fevil.invalid", null, "/admin"), "/admin")
    assert.equal(loginReturnPath("?redirect=%2F%2Fevil.invalid", null, "/solicitud"), "/solicitud")
    assert.equal(loginReturnPath("", { pathname: "/admin/products", search: "?page=2", hash: "#sku" }, "/admin"), "/admin/products?page=2#sku")
    assert.equal(loginReturnPath("", { pathname: "//evil.invalid" }, "/admin"), "/admin")
})

test("the shared login uses only a validated redirect query or validated saved location", () => {
    const destinations = []
    let options, location = { search: "?redirect=%2Fadmin%2Fproducts%3Fpage%3D2%23sku", state: null }
    const { CredentialLoginPage } = loader({ "react-i18next": { useTranslation: () => ({ t: key => key }) },
        "react-hook-form": { useForm: () => ({ register: () => ({}), handleSubmit: fn => fn, formState: { errors: {} } }) }, "@hookform/resolvers/zod": { zodResolver: () => () => ({}) },
        "@tanstack/react-query": { useMutation: value => { options = value; return { isPending: false } } },
        "react-router-dom": { useLocation: () => location, useNavigate: () => (to, opts) => destinations.push([to, opts]) },
        "@/shared/component/authCard.component": { AuthCard: "AuthCard" },
    })("src/shared/auth/credentialLoginPage.component.tsx")
    const render = () => CredentialLoginPage({ i18nPrefix: "auth.adminLogin", schema: {}, defaultValues: {}, loginAPI() {}, isApiError: () => false, onLogin() {}, fallbackPath: "/admin", identifier: { name: "username", type: "text", icon: "Icon" } })
    render(); options.onSuccess({ data: {} })
    location = { search: "?redirect=%2F%2Fevil.invalid", state: null }; render(); options.onSuccess({ data: {} })
    assert.deepEqual(destinations, [["/admin/products?page=2#sku", { replace: true }], ["/admin", { replace: true }]])
})
