const { test } = require("node:test")
const assert = require("node:assert/strict")
const fs = require("node:fs")
const path = require("node:path")
const vm = require("node:vm")
const ts = require("typescript")

// Same technique as the other script tests: transpile the real module, replace hooks/leaf components by
// name and inspect the returned element tree.
function loader(overrides = {}) {
    const cache = new Map()
    function load(file) {
        file = path.resolve(file)
        if (cache.has(file)) return cache.get(file).exports
        const module = { exports: {} }; cache.set(file, module)
        const source = ts.transpileModule(fs.readFileSync(file, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } }).outputText
        const localRequire = name => {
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
const t = (key, options) => options ? `${key}${JSON.stringify(options)}` : key
const i18n = { "react-i18next": { useTranslation: () => ({ t }) } }

// 2026-12-04: una materia prima importada (PCI) solo lleva su costo por libra (precio, flete y aduana se eliminaron).
test("raw material edit mapping keeps the cost per pound and no import components", () => {
    const { toRawMaterialFormValues } = loader()("src/feature/rawMaterial/util/rawMaterialForm.ts")
    const row = { code: "PCI-1", displayName: "Synthetic import", ingredientType: "fruit", costPerUnit: 1.5345, origin: "imported",
        translations: [{ language: "en", displayName: "Imported fruit" }] }
    const values = toRawMaterialFormValues(row)
    assert.equal(values.costPerUnit, 1.5345)
    assert.equal(values.origin, "imported")
    assert.equal("importCost" in values, false)
    assert.equal(values.translations.en.displayName, "Imported fruit")
    const legacy = toRawMaterialFormValues({ ...row, origin: "plant", costPerUnit: null, translations: [] })
    assert.equal(legacy.costPerUnit, undefined)
    assert.equal(legacy.translations.en.displayName, "")
})

test("an imported raw material asks only for its editable cost per pound", () => {
    const values = { origin: "imported" }
    const fields = new Map()
    const { RawMaterialForm } = loader({ ...i18n })("src/feature/rawMaterial/component/rawMaterialForm.component.tsx")
    const all = tree => !tree || typeof tree !== "object" ? [] : [tree, ...[].concat(tree.props?.children ?? []).flat(Infinity).flatMap(all)]
    const nodes = all(RawMaterialForm({ register: (name, options) => { fields.set(name, options ?? {}); return { name } }, errors: {}, watch: name => values[name], setValue() {} }))
    const names = nodes.map(node => node.props?.name).filter(Boolean)
    assert.ok(names.includes("costPerUnit"))
    assert.equal(names.some(name => String(name).startsWith("importCost")), false)
    assert.equal(nodes.find(node => node.props?.name === "costPerUnit").props.inputProps.readOnly, false)
})

test("changing a GTQ per-weight cost to percentage clears the hidden currency and remains valid", () => {
    const values = { displayName: "Synthetic cost", value: 2, calculationType: "per_weight", currency: "GTQ" }
    const fields = new Map()
    const setValueCalls = []
    const { ProcessingCostForm } = loader(i18n)("src/feature/processingCost/component/processingCostForm.component.tsx")
    const render = () => all(ProcessingCostForm({
        register: (name, options) => { fields.set(name, options ?? {}); return { name } },
        errors: {}, watch: name => values[name],
        setValue: (name, value, options) => { values[name] = value; setValueCalls.push({ name, value, options }) },
    }))
    const before = render()
    assert.ok(before.some(node => node.props?.id === "currency"))
    const field = fields.get("calculationType")
    assert.equal(typeof field.onChange, "function")
    values.calculationType = "percentage"
    field.onChange({ target: { value: "percentage" } })
    assert.equal(values.currency, "USD")
    assert.equal(render().some(node => node.props?.id === "currency"), false)
    const { createProcessingCostSchema, updateProcessingCostSchema } = loader()("src/feature/processingCost/schema/processingCost.schema.ts")
    assert.equal(createProcessingCostSchema.safeParse(values).success, true)
    assert.equal(updateProcessingCostSchema.safeParse(values).success, true)
    assert.deepEqual(setValueCalls, [{ name: "currency", value: "USD", options: { shouldDirty: true, shouldValidate: true } }])
    field.onChange({ target: { value: "per_weight" } })
    assert.equal(setValueCalls.length, 1)
})

test("percentage suggests Other only when the cost is still classified as manufacturing", () => {
    for (const costType of ["manufacturing", "sales", "other"]) {
        const values = { calculationType: "per_weight", currency: "GTQ", costType }
        const fields = new Map()
        const { ProcessingCostForm } = loader(i18n)("src/feature/processingCost/component/processingCostForm.component.tsx")
        ProcessingCostForm({ register: (name, options) => { fields.set(name, options ?? {}); return { name } }, errors: {},
            watch: name => values[name], setValue: (name, value) => { values[name] = value } })
        fields.get("calculationType").onChange({ target: { value: "percentage" } })
        assert.equal(values.costType, costType === "manufacturing" ? "other" : costType)
        assert.equal(values.currency, "USD")
    }
})

test("processing cost edit values retain GTQ precision, classification and optional fields", () => {
    const { toProcessingCostFormValues } = loader()("src/feature/processingCost/util/processingCostForm.ts")
    const cost = { displayName: "Synthetic cost", value: 0.2344, valueGtq: 0.234444, calculationType: "per_weight", currency: "GTQ",
        code: "CF-001", costType: "manufacturing", translations: [{ language: "en", displayName: "English cost" }] }
    const before = structuredClone(cost)
    assert.deepEqual(toProcessingCostFormValues(cost), { displayName: cost.displayName, value: 0.234444, calculationType: "per_weight", currency: "GTQ",
        code: "CF-001", costType: "manufacturing", isActive: undefined, reason: "", translations: { en: { displayName: "English cost" } } })
    const optional = toProcessingCostFormValues({ ...cost, currency: "USD", code: null, translations: [] })
    assert.equal(optional.value, 0.2344)
    assert.equal(optional.code, "")
    assert.equal("costItem" in optional, false)
    assert.equal(optional.translations.en.displayName, "")
    assert.equal(toProcessingCostFormValues({ ...cost, valueGtq: null }).value, cost.value)
    assert.deepEqual(cost, before)
})

test("processing cost fields and table use ES/EN text while preserving source currency values", () => {
    for (const language of ["es", "en"]) {
        const resources = require(`../src/shared/i18n/locales/${language}/translation.json`)
        const translate = (key, options = {}) => key.split(".").reduce((value, part) => value?.[part], resources)?.replace(/{{(\w+)}}/g, (_, name) => options[name]) ?? key
        const overrides = { "react-i18next": { useTranslation: () => ({ t: translate, i18n: { language } }) },
            "@/feature/processingCost/api/processingCost.api": { getProcessingCostsPaginatedAPI() {} } }
        const load = loader(overrides)
        const { ProcessingCostForm } = load("src/feature/processingCost/component/processingCostForm.component.tsx")
        const nodes = all(ProcessingCostForm({ register: name => ({ name }), errors: {}, watch: name => ({ calculationType: "per_weight", currency: "GTQ" })[name], setValue() {} }))
        // "Rubro de costo" eliminado (2026-12-03): el formulario ya no lo pide.
        assert.equal(nodes.some(node => node.props?.id === "costItem"), false)
        assert.ok(nodes.some(node => node.props?.id === "code"))
        const { ProcessingCostTable } = load("src/feature/processingCost/component/processingCostTable.component.tsx")
        const { columns } = ProcessingCostTable().props
        assert.deepEqual(columns.map(column => column.key), ["code", "displayName", "costType", "value", "unit", "isActive", "updatedAt"])
        const render = (key, cost) => columns.find(column => column.key === key).render(cost)
        assert.equal(render("value", { calculationType: "percentage", value: 2, currency: "USD" }), "2%")
        const gtq = { calculationType: "per_weight", currency: "GTQ", value: 0.2344, valueGtq: 0.234444 }
        assert.equal(render("value", gtq), translate("processingCost.table.gtqPerPound", { value: gtq.valueGtq }))
        assert.equal(render("code", { code: null }), "—")
    }
})

// Enlaces al sitio actual de Legumex en el idioma de la página (fea2f1b): /contact-us/ ya no existe (404).
test("site navigation opens the current Legumex site in the page language and closes the mobile menu", () => {
    for (const [i18nState, lang] of [[{ resolvedLanguage: "es", language: "es" }, "es"], [{ resolvedLanguage: undefined, language: "en-US" }, "en"]]) {
        const { SiteNavigation } = loader({ "react-i18next": { useTranslation: () => ({ t, i18n: i18nState }) } })("src/shared/layout/SiteNavigation.tsx")
        let closed = 0
        const nodes = all(SiteNavigation({ orientation: "vertical", onLinkClick: () => closed++ }))
        const link = key => nodes.find(node => node.type === "a" && node.props.children === key)
        assert.equal(link("site.nav.contact").props.href, `https://agroindustrialegumex.com/contacto.php?lang=${lang}`)
        assert.equal(link("site.nav.about").props.href, `https://agroindustrialegumex.com/?lang=${lang}#nosotros`)
        for (const key of ["site.nav.about", "site.nav.contact"]) {
            assert.equal(link(key).props.target, "_blank")
            assert.equal(link(key).props.rel, "noopener noreferrer")
        }
        link("site.nav.contact").props.onClick()
        assert.equal(closed, 1)
        assert.ok(!nodes.some(node => node.type === "button"))
    }
})

function stateHarness() {
    const slots = []
    let cursor = 0
    return {
        begin() { cursor = 0 },
        useState(initial) { const index = cursor++; if (!(index in slots)) slots[index] = typeof initial === "function" ? initial() : initial; return [slots[index], value => { slots[index] = typeof value === "function" ? value(slots[index]) : value }] },
    }
}

test("catalog creatable select opens the create modal with the typed name and selects what it creates", () => {
    const state = stateHarness()
    const { CatalogCreatableSelect } = loader({ ...i18n, react: { useState: state.useState }, "@/shared/component/creatableSearchableSelect.component": { CreatableSearchableSelect: "CreatableSearchableSelect" } })("src/shared/component/catalogCreatableSelect.component.tsx")
    const changes = []
    const options = [{ value: 1, label: "Bolsa" }, { value: 2, label: "Caja" }]
    const render = () => { state.begin(); return all(CatalogCreatableSelect({ inputId: "x", value: 2, onChange: value => changes.push(value), options, renderCreateModal: props => ({ type: "Modal", props }) })) }
    let select = render().find(node => node.type === "CreatableSearchableSelect")
    assert.deepEqual(select.props.value, options[1])
    assert.equal(select.props.isClearable, true)
    assert.equal(render().find(node => node.type === "Modal"), undefined)
    select.props.onChange(null)
    select.props.onChange(options[0])
    assert.deepEqual(changes, [undefined, 1])
    select.props.onCreateOption("Etiqueta")
    const modal = render().find(node => node.type === "Modal")
    assert.equal(modal.props.initialDisplayName, "Etiqueta")
    modal.props.onCreated({ id: 9 })
    assert.deepEqual(changes, [undefined, 1, 9])
    assert.equal(render().find(node => node.type === "Modal"), undefined)
    select = render().find(node => node.type === "CreatableSearchableSelect")
    select.props.onCreateOption("Otro")
    render().find(node => node.type === "Modal").props.onClose()
    assert.equal(render().find(node => node.type === "Modal"), undefined)
    assert.deepEqual(changes, [undefined, 1, 9])
})

function loginHarness({ error = null, isPending = false, from } = {}) {
    let mutationOptions
    const navigations = [], toasts = [], registered = []
    const overrides = {
        ...i18n,
        "react-hook-form": { useForm: () => ({ register: name => { registered.push(name); return { name } }, handleSubmit: fn => fn, formState: { errors: { email: { type: "too_small" } } } }) },
        "@hookform/resolvers/zod": { zodResolver: () => () => ({}) },
        "@tanstack/react-query": { useMutation: options => { mutationOptions = options; return { error, isPending, mutate() {} } } },
        "react-router-dom": { useNavigate: () => (to, options) => navigations.push([to, options]), useLocation: () => ({ state: from ? { from: { pathname: from } } : null }) },
        sonner: { toast: { error: message => toasts.push(message) } },
        "@/shared/component/authCard.component": { AuthCard: "AuthCard" },
        "@/shared/component/formField.component": { FormField: "FormField" },
        "@/shared/component/input.component": { Input: "Input" },
        "@/shared/component/passwordInput.component": { PasswordInput: "PasswordInput" },
    }
    const { CredentialLoginPage } = loader(overrides)("src/shared/auth/credentialLoginPage.component.tsx")
    const sessions = []
    const tree = CredentialLoginPage({
        i18nPrefix: "auth.salespersonLogin", schema: {}, defaultValues: { email: "", password: "" }, loginAPI() {},
        isApiError: value => value instanceof Error && "status" in value, onLogin: session => sessions.push(session), fallbackPath: "/solicitud",
        identifier: { name: "email", type: "email", icon: "MailIcon" },
    })
    return { nodes: all(tree), card: tree, mutationOptions, navigations, toasts, sessions, registered }
}

test("credential login keeps fields, labels and translated keys per login", () => {
    const h = loginHarness()
    assert.deepEqual([h.card.props.title, h.card.props.submitLabel, h.card.props.lockedMessage], ["auth.salespersonLogin.title", "auth.salespersonLogin.submit", undefined])
    const identifier = h.nodes.find(node => node.type === "Input").props
    assert.deepEqual([identifier.id, identifier.type, identifier.autoComplete, identifier.placeholder, identifier.preserveCase, identifier.hasError], ["email", "email", "email", "auth.salespersonLogin.emailPlaceholder", undefined, true])
    const fields = h.nodes.filter(node => node.type === "FormField").map(node => [node.props.label, node.props.htmlFor, node.props.required])
    assert.deepEqual(fields, [["auth.salespersonLogin.email", "email", true], ["auth.salespersonLogin.password", "password", true]])
    assert.ok(h.nodes.some(node => node.type === "MailIcon"))
    assert.deepEqual(h.registered, ["email", "password"])
    assert.equal(h.nodes.find(node => node.type === "PasswordInput").props.showPasswordLabel, "auth.salespersonLogin.showPassword")
})

test("credential login stores the session, returns to the protected page and shows only the locked error banner", () => {
    const fresh = loginHarness()
    fresh.mutationOptions.onSuccess({ data: { token: "x" } })
    assert.deepEqual(fresh.sessions, [{ token: "x" }])
    assert.deepEqual(fresh.navigations, [["/solicitud", { replace: true }]])
    const redirected = loginHarness({ from: "/solicitud/a-la-medida" })
    redirected.mutationOptions.onSuccess({ data: {} })
    assert.deepEqual(redirected.navigations, [["/solicitud/a-la-medida", { replace: true }]])
    redirected.mutationOptions.onError(new Error("Credenciales inválidas"))
    assert.deepEqual(redirected.toasts, ["Credenciales inválidas"])
    const locked = Object.assign(new Error("Cuenta bloqueada"), { status: 423 })
    assert.equal(loginHarness({ error: locked }).card.props.lockedMessage, "Cuenta bloqueada")
    assert.equal(loginHarness({ error: Object.assign(new Error("No"), { status: 401 }) }).card.props.lockedMessage, undefined)
})

test("quote order: results, steps, new quote and clearing the order", () => {
    const state = stateHarness()
    const { useQuoteOrder } = loader({ react: { useState: state.useState } })("src/feature/quote/hook/useQuoteOrder.ts")
    let rotations = 0
    const useOrderRender = () => { state.begin(); return useQuoteOrder(() => { rotations++ }) }
    const order = useOrderRender
    assert.deepEqual([order().wizardStep, order().currentResult, order().quotedLines, order().formResetKey], ["mode", null, [], 0])
    order().addQuotedLine({ id: 1 })
    order().addQuotedLine({ id: 2 })
    assert.deepEqual([order().currentResult, order().quotedLines], [{ id: 2 }, [{ id: 1 }, { id: 2 }]])
    order().handleStepChange("total")
    assert.deepEqual([order().wizardStep, order().currentResult], ["total", { id: 2 }])
    order().handleStepChange("pallets")
    assert.deepEqual([order().wizardStep, order().currentResult], ["pallets", null])
    order().addQuotedLine({ id: 3 })
    order().handleQuoteAnother()
    assert.deepEqual([order().wizardStep, order().currentResult, order().quotedLines.length, order().formResetKey, rotations], ["mode", null, 3, 1, 1])
    order().handleClearOrder()
    assert.deepEqual([order().quotedLines, order().formResetKey, rotations], [[], 2, 2])
})

test("quote wizard content keeps the form as the first child of the same root on every step", () => {
    const { QuoteWizardContent } = loader({ ...i18n, "@/shared/component/spinner.component": { Spinner: "Spinner" } })("src/feature/quote/component/quoteWizardContent.component.tsx")
    const { WIZARD_DETAILS_LAYOUT_CLASSNAME, WIZARD_STEP_LAYOUT_CLASSNAME } = loader()("src/feature/quote/constant/quoteWizardLayout.ts")
    const props = { isLoadingCatalog: false, hasCatalogError: false, form: { type: "Form", props: {} }, result: { type: "Result", props: {} }, orderSummary: { type: "Summary", props: {} } }
    const total = QuoteWizardContent({ ...props, wizardStep: "total" })
    const pallets = QuoteWizardContent({ ...props, wizardStep: "pallets" })
    assert.equal(total.type, "div"); assert.equal(pallets.type, "div")
    assert.equal(total.props.className, WIZARD_DETAILS_LAYOUT_CLASSNAME)
    assert.equal(pallets.props.className, WIZARD_STEP_LAYOUT_CLASSNAME)
    assert.equal(total.props.children[0].type, "Form")
    assert.equal(pallets.props.children[0].type, "Form")
    assert.deepEqual(total.props.children[1].props.children.map(child => child.type), ["Result", "Summary"])
    assert.equal(pallets.props.children[1].type, "Summary")
    assert.ok(!all(pallets).some(node => node.type === "Result"))
    assert.equal(QuoteWizardContent({ ...props, wizardStep: "pallets", orderSummary: false }).props.children[1], false)
    assert.equal(QuoteWizardContent({ ...props, wizardStep: "total", isLoadingCatalog: true }).type, "Spinner")
    const error = QuoteWizardContent({ ...props, wizardStep: "total", hasCatalogError: true })
    assert.deepEqual([error.type, error.props.children], ["p", "common.loadError"])
})

test("subcategory category selector follows the active language without changing selected IDs", () => {
    let language = "es"
    const changes = []
    const { CategorySelect } = loader({
        "react-i18next": { useTranslation: () => ({ t, i18n: { resolvedLanguage: language, language } }) },
        "@tanstack/react-query": { useQuery: () => ({ data: { data: [
            { id: 1, displayName: "Congelados", isActive: true, translations: [{ language: "en", displayName: "Frozen products" }] },
            { id: 2, displayName: "Sin traduccion", isActive: true, translations: [] },
            { id: 3, displayName: "Vacia", isActive: true, translations: [{ language: "en", displayName: "  " }] },
            { id: 4, displayName: "Inactiva", isActive: false, translations: [] },
        ] } }) },
        "@/feature/category/api/category.api": { getCategoriesAPI() {} },
        "@/shared/component/searchableSelect.component": { SearchableSelect: "Select" },
    })("src/feature/category/component/categorySelect.component.tsx")
    const render = () => CategorySelect({ value: 1, onChange: value => changes.push(value) }).props
    assert.equal(render().value.label, "Congelados")
    language = "en-US"
    assert.equal(render().value.label, "Frozen products")
    assert.deepEqual(render().options.map(row => row.label), ["Frozen products", "Sin traduccion", "Vacia"])
    render().onChange({ value: 2 })
    render().onChange(null)
    assert.deepEqual(changes, [2, undefined])
    language = "es"
    assert.equal(render().value.label, "Congelados")
})

test("product form translates both category selectors and preserves filtering and IDs on language change", () => {
    let language = "en-US"
    const state = stateHarness(), changes = []
    const categories = [
        { id: 1, displayName: "CONGELADO", isActive: true, translations: [{ language: "en", displayName: "FROZEN" }] },
        { id: 2, displayName: "Otro", isActive: true, translations: [] },
    ]
    const subCategories = [
        { id: 10, categoryId: 1, displayName: "Vegetales", isActive: true, translations: [{ language: "en", displayName: "Vegetables" }] },
        { id: 11, categoryId: 1, displayName: "Sin traduccion", isActive: true, translations: [] },
        { id: 12, categoryId: 2, displayName: "Otra categoria", isActive: true, translations: [] },
        { id: 13, categoryId: 1, displayName: "Inactiva", isActive: false, translations: [] },
    ]
    const { ProductCategorySelect } = loader({
        react: { ...require("react"), useState: state.useState },
        "react-i18next": { useTranslation: () => ({ t, i18n: { language, resolvedLanguage: language } }) },
        "@tanstack/react-query": { useQuery: ({ queryKey }) => ({ data: { data: queryKey[0] === "categories" ? categories : subCategories } }) },
        "@/feature/category/api/category.api": { getCategoriesAPI() {} },
        "@/feature/category/api/subCategory.api": { getSubCategoriesAPI() {} },
        "@/shared/component/catalogCreatableSelect.component": { CatalogCreatableSelect: "Select" },
        "@/feature/category/component/createCategoryModal.component": { CreateCategoryModal: "CategoryModal" },
        "@/feature/category/component/createSubCategoryModal.component": { CreateSubCategoryModal: "SubCategoryModal" },
        "@/shared/component/formField.component": { FormField: "Field" },
    })("src/feature/product/component/productCategorySelect.component.tsx")
    const render = () => { state.begin(); return all(ProductCategorySelect({ inputId: "subcategory", value: 10, onChange: value => changes.push(value) })).filter(node => node.type === "Select").map(node => node.props) }
    assert.equal(render()[0].options.find(option => option.value === render()[0].value).label, "FROZEN")
    assert.equal(render()[1].options.find(option => option.value === render()[1].value).label, "Vegetables")
    assert.deepEqual(render()[1].options.map(row => row.value), [10, 11])
    assert.equal(render()[1].options[1].label, "Sin traduccion")
    language = "es"
    assert.equal(render()[0].options.find(option => option.value === render()[0].value).label, "CONGELADO")
    assert.equal(render()[1].options.find(option => option.value === render()[1].value).label, "Vegetales")
    assert.deepEqual(changes, [])
    render()[0].onChange(2)
    assert.deepEqual(changes, [undefined])
    assert.deepEqual(render()[1].options.map(row => row.value), [12])
})

test("admin quote order: recalculating after Editar replaces this pass's unsaved line instead of duplicating it", () => {
    const state = stateHarness()
    const { useQuoteOrder } = loader({ react: { useState: state.useState } })("src/feature/quote/hook/useQuoteOrder.ts")
    const useOrderRender = () => { state.begin(); return useQuoteOrder() }
    const order = useOrderRender
    order().addQuotedLine({ id: 1 })
    assert.deepEqual(order().previousSessionLine(), { id: 1 })
    order().addQuotedLine({ id: 2 }, true)
    assert.deepEqual(order().quotedLines, [{ id: 2 }])
    order().handleQuoteAnother()
    assert.equal(order().previousSessionLine(), null)
    order().addQuotedLine({ id: 3 }, true)
    assert.deepEqual(order().quotedLines, [{ id: 2 }, { id: 3 }])
})
