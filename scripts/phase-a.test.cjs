const { test } = require("node:test")
const assert = require("node:assert/strict")
const fs = require("node:fs")
const path = require("node:path")
const vm = require("node:vm")
const ts = require("typescript")
const React = require("react")
const { renderToStaticMarkup } = require("react-dom/server")
const { QueryClient, QueryClientProvider } = require("@tanstack/react-query")
const { createInstance } = require("i18next")

function loader(overrides = {}) {
    const cache = new Map()
    function load(file) {
        file = path.resolve(file)
        if (cache.has(file)) return cache.get(file).exports
        const module = { exports: {} }
        cache.set(file, module)
        const source = ts.transpileModule(fs.readFileSync(file, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } }).outputText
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
function stateHarness() {
    const values = []
    let cursor = 0
    return { begin() { cursor = 0 }, useState(initial) {
        const index = cursor++
        if (!(index in values)) values[index] = typeof initial === "function" ? initial() : initial
        return [values[index], next => { values[index] = typeof next === "function" ? next(values[index]) : next }]
    } }
}
const all = tree => !tree || typeof tree !== "object" ? [] : [tree, ...[].concat(tree.props?.children ?? []).flat(Infinity).flatMap(all)]
const prefix = "src/feature/rawMaterialTransformation/"
async function translation(language) {
    const i18n = createInstance()
    await i18n.init({ lng: language, resources: { [language]: { translation: require(`../src/shared/i18n/locales/${language}/translation.json`) } } })
    return { i18n, "react-i18next": { useTranslation: () => ({ t: i18n.t.bind(i18n), i18n }) } }
}
const capacity = { id: 8, revision: 3, capacityLbPerHour: 2200, inputState: "frozen", isActive: true, transformationCount: 4 }

test("navigation confirmation only applies to same-origin route changes with a plain left click", () => {
    const { shouldConfirmNavigation } = loader()("src/shared/hook/useUnsavedChangesWarning.ts")
    const event = { button: 0, ctrlKey: false, metaKey: false, shiftKey: false, altKey: false, defaultPrevented: false }
    const current = { href: "https://legumex.example/admin/products?search=one#top" }
    const anchor = (href, target = "", download = false) => ({ href, target, hasAttribute: name => name === "download" && download })
    assert.equal(shouldConfirmNavigation(event, anchor("/admin/clients"), current), true)
    assert.equal(shouldConfirmNavigation(event, anchor("?search=two"), current), true)
    for (const link of [anchor("/admin/clients", "_blank"), anchor("https://other.example/admin/products"), anchor("/admin/clients", "", true), anchor(current.href), anchor("#bottom"), anchor("mailto:person@example.com")]) {
        assert.equal(shouldConfirmNavigation(event, link, current), false)
    }
    for (const key of ["ctrlKey", "metaKey", "shiftKey", "altKey", "defaultPrevented"]) assert.equal(shouldConfirmNavigation({ ...event, [key]: true }, anchor("/admin/clients"), current), false)
    assert.equal(shouldConfirmNavigation({ ...event, button: 1 }, anchor("/admin/clients"), current), false)
})

test("unsaved warning blocks the click immediately, awaits the dialog and navigates only on acceptance", async () => {
    const saved = { window: global.window, document: global.document, Element: global.Element }
    const listeners = new Map(), navigations = []
    let cleanup, confirmed = 0, answer
    const anchor = { href: "/admin/clients?search=one#last", target: "", hasAttribute: () => false }
    global.Element = class { closest() { return anchor } }
    global.window = { location: { href: "https://legumex.example/admin/products" }, addEventListener: (name, fn) => listeners.set(name, fn), removeEventListener: name => listeners.delete(name) }
    global.document = { addEventListener: (name, fn, capture) => { assert.equal(capture, true); listeners.set(name, fn) }, removeEventListener: (name, fn, capture) => { assert.equal(capture, true); listeners.delete(name) } }
    try {
        const { useUnsavedChangesWarning } = loader({ react: { useEffect: effect => { cleanup = effect() } },
            "react-i18next": { useTranslation: () => ({ t: key => key }) },
            "react-router-dom": { useNavigate: () => path => navigations.push(path) },
            "@/shared/hook/useConfirm": { useConfirm: () => () => { confirmed++; return new Promise(resolve => { answer = resolve }) } },
        })("src/shared/hook/useUnsavedChangesWarning.ts")
        useUnsavedChangesWarning(false)
        assert.equal(listeners.size, 0)
        useUnsavedChangesWarning(true)
        assert.equal(listeners.size, 2)
        let prevented = 0, stopped = 0
        const click = () => listeners.get("click")({ target: new global.Element(), button: 0, preventDefault() { prevented++ }, stopPropagation() { stopped++ } })
        click()
        assert.equal(confirmed, 1)
        assert.equal(prevented, 1)
        assert.equal(stopped, 1)
        assert.deepEqual(navigations, [])
        click()
        assert.equal(confirmed, 1)
        answer(false)
        await Promise.resolve()
        assert.deepEqual(navigations, [])
        click()
        answer(true)
        await Promise.resolve()
        assert.deepEqual(navigations, ["/admin/clients?search=one#last"])
        const event = { preventDefault() { prevented++ } }
        listeners.get("beforeunload")(event)
        assert.equal(prevented, 4)
        assert.equal(event.returnValue, "")
        click()
        cleanup()
        answer(true)
        await Promise.resolve()
        assert.equal(navigations.length, 1)
        assert.equal(listeners.size, 0)
    } finally { Object.assign(global, saved) }
})

for (const language of ["es", "en"]) test(`missing notice traverses nested fields and array rows, translates labels and includes reasons (${language})`, async () => {
    const tr = await translation(language)
    const { MissingFieldsNotice } = loader(tr)("src/shared/component/missingFieldsNotice.component.tsx")
    const props = { errors: { displayName: { type: "required" }, positions: [undefined, undefined, undefined, { salary: { type: "required" }, bonus: { type: "required" } }], settings: { nested: { amount: { message: "invalid" } } }, unknown: { type: "required" } },
        labels: { displayName: "Name", positions: "Positions", settings: "Settings" }, reasons: ["Wait for calculation"], show: true }
    const html = renderToStaticMarkup(React.createElement(MissingFieldsNotice, props))
    assert.ok(html.includes('role="alert"'))
    assert.ok(html.includes(tr.i18n.t("common.missingToSave", { fields: ["Name", tr.i18n.t("common.fieldRow", { field: "Positions", row: 4 }), "Settings", "unknown", "Wait for calculation"].join(", ") })))
    assert.equal(html.match(/Positions/g).length, 1)
    assert.equal(renderToStaticMarkup(React.createElement(MissingFieldsNotice, { ...props, show: false })), "")
    assert.equal(renderToStaticMarkup(React.createElement(MissingFieldsNotice, { ...props, errors: {}, reasons: [] })), "")
    assert.ok(renderToStaticMarkup(React.createElement(MissingFieldsNotice, { ...props, errors: {} })).includes("Wait for calculation"))
})

test("remembered values use a scoped key and tolerate blocked or unavailable localStorage", () => {
    const descriptor = Object.getOwnPropertyDescriptor(global, "localStorage")
    const values = new Map()
    try {
        Object.defineProperty(global, "localStorage", { configurable: true, value: { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) } })
        const { readRemembered, writeRemembered } = loader()("src/shared/utils/rememberedValues.ts")
        assert.equal(readRemembered("shift"), undefined)
        writeRemembered("shift", "PM")
        assert.equal(readRemembered("shift"), "PM")
        assert.equal(values.get("legumex.remember.shift"), "PM")
        Object.defineProperty(global, "localStorage", { configurable: true, value: { getItem() { throw Error("Denied") }, setItem() { throw Error("Quota exceeded") } } })
        assert.equal(readRemembered("shift"), undefined)
        assert.equal(writeRemembered("shift", "AM"), undefined)
        Object.defineProperty(global, "localStorage", { configurable: true, get() { throw Error("SecurityError") } })
        assert.equal(readRemembered("shift"), undefined)
        assert.equal(writeRemembered("shift", "AM"), undefined)
    } finally {
        if (descriptor) Object.defineProperty(global, "localStorage", descriptor)
        else delete global.localStorage
    }
})

test("stage defaults remain raw material for reception/washing and frozen for all later stages", () => {
    const { defaultInputState } = loader()(prefix + "util/lineCapacityDefaults.ts")
    for (const stage of ["reception", "washing"]) assert.equal(defaultInputState(stage), "raw_material")
    for (const stage of ["trimming", "processing", "freezing"]) assert.equal(defaultInputState(stage), "frozen")
})

for (const language of ["es", "en"]) test(`inline capacities render existing/missing values according to create/edit permissions (${language})`, async () => {
    const tr = await translation(language)
    for (const existing of [false, true]) for (const permission of ["none", "create", "edit"]) {
        const client = new QueryClient()
        const { StageCapacityInlineEditor } = loader({ ...tr,
            "@/shared/hook/useConfirm": { useConfirm: () => async () => true },
            "@/shared/auth/usePermission": { usePermission: () => ({ hasPermission: name => name === `transformationSettings:${permission}` }) },
            "@/feature/rawMaterialTransformation/api/lineCapacity.api": { createLineCapacityAPI() {}, updateLineCapacityAPI() {} },
        })(prefix + "component/stageCapacityInlineEditor.component.tsx")
        const html = renderToStaticMarkup(React.createElement(QueryClientProvider, { client }, React.createElement(StageCapacityInlineEditor, { source: { id: 3, code: "PIN-RAW" }, stage: "freezing", templateId: 2, capacity: existing ? capacity : undefined, onSaved() {} })))
        assert.equal(html.includes('type="number"'), !existing && permission === "create")
        assert.equal(html.includes(tr.i18n.t("lineCapacity.inline.edit")), existing && permission === "edit")
        if (existing) assert.ok(html.includes("2,200 lb/h"))
        assert.equal(/(?:lineCapacity|transformationOperation)\.[a-zA-Z]/.test(html), false)
        client.clear()
    }
})

async function inlineHarness(existing, permission = true, source = { id: 3, code: "PIN-RAW" }, confirm = async () => true) {
    const tr = await translation("es"), state = stateHarness(), calls = [], invalidations = [], toasts = [], errors = []
    const values = {}, rules = new Map()
    let mutation, saved = 0
    const { StageCapacityInlineEditor } = loader({ ...tr,
        "@/shared/hook/useConfirm": { useConfirm: () => confirm },
        react: { ...React, useState: state.useState, useId: () => "inline-test" },
        "react-hook-form": { useWatch: ({ name }) => values[name], useForm: ({ defaultValues }) => {
            if (!Object.keys(values).length) Object.assign(values, defaultValues)
            return { register(name, options = {}) { rules.set(name, options); return { name } }, reset(next) { Object.assign(values, next) }, setValue(name, value) { values[name] = value }, control: {}, formState: { errors: {} },
                handleSubmit: fn => async () => { if ([...rules].every(([name, rule]) => !rule.validate || rule.validate(values[name]))) await fn(values) } }
        } },
        "@tanstack/react-query": { useQueryClient: () => ({ invalidateQueries: async ({ queryKey }) => invalidations.push(queryKey) }), useMutation: options => {
            mutation = options
            return { isPending: false, mutate: value => calls.push({ ...value }) }
        } },
        "sonner": { toast: { success: value => toasts.push(value) } },
        "@/shared/i18n/showErrorToast": { showErrorToast: error => errors.push(error) },
        "@/shared/auth/usePermission": { usePermission: () => ({ hasPermission: () => permission }) },
        "@/feature/rawMaterialTransformation/api/lineCapacity.api": { createLineCapacityAPI: async value => ({ kind: "create", value }), updateLineCapacityAPI: async (id, value) => ({ kind: "update", id, value }) },
    })(prefix + "component/stageCapacityInlineEditor.component.tsx")
    const render = () => { state.begin(); return all(StageCapacityInlineEditor({ source, stage: "freezing", templateId: 2, capacity: existing, onSaved() { saved++ } })) }
    const button = key => render().find(node => node.props?.children === tr.i18n.t(key))
    return { values, calls, invalidations, toasts, errors, render, button, get mutation() { return mutation }, get saved() { return saved } }
}

test("inline create validates lb/h, sends the source/stage/template, invalidates costs and reports errors", async () => {
    const h = await inlineHarness()
    h.render()
    assert.equal(h.values.inputState, "frozen")
    for (const value of [0, -1, NaN, Infinity]) { h.values.capacityLbPerHour = value; await h.button("lineCapacity.inline.save").props.onClick(); assert.equal(h.calls.length, 0) }
    h.values.capacityLbPerHour = 2200
    await h.button("lineCapacity.inline.save").props.onClick()
    assert.equal(h.calls.length, 1)
    assert.deepEqual(await h.mutation.mutationFn(h.calls[0]), { kind: "create", value: { unprocessedRawMaterialId: 3, stage: "freezing", templateId: 2, inputState: "frozen", capacityLbPerHour: 2200, isActive: true } })
    const failure = Error("Synthetic revision conflict")
    h.mutation.onError(failure)
    assert.equal(h.errors[0], failure)
    assert.ok(h.render().some(node => node.props?.role === "alert" && node.props.children === failure.message))
    await h.mutation.onSuccess({ message: "Saved" })
    assert.deepEqual(h.invalidations, ["lineCapacities", "operationOptions", "operationConfigurations", "rawMaterialTransformations", "rawMaterials", "rawMaterial"].map(key => [key]))
    assert.equal(h.saved, 1)
    assert.deepEqual(h.toasts, ["Saved"])
})

test("inline edits require confirmation only for changed values in use and preserve revision/active status", async () => {
    const confirmations = []
    let approve = false
    const confirm = async ({ message }) => { confirmations.push(message); return approve }
    {
        const h = await inlineHarness(capacity, true, undefined, confirm)
        h.button("lineCapacity.inline.edit").props.onClick()
        h.values.capacityLbPerHour = 2400
        await h.button("lineCapacity.inline.save").props.onClick()
        assert.equal(h.calls.length, 0)
        assert.ok(confirmations[0].includes("4"))
        approve = true
        await h.button("lineCapacity.inline.save").props.onClick()
        assert.deepEqual(await h.mutation.mutationFn(h.calls[0]), { kind: "update", id: 8, value: { inputState: "frozen", capacityLbPerHour: 2400, isActive: true, expectedVersion: 3 } })
        h.values.capacityLbPerHour = 2200
        await h.button("lineCapacity.inline.save").props.onClick()
        assert.equal(confirmations.length, 2)
        const noSource = await inlineHarness(undefined, true, null)
        noSource.values.capacityLbPerHour = 2200
        assert.equal(noSource.button("lineCapacity.inline.save").props.disabled, true)
        await noSource.button("lineCapacity.inline.save").props.onClick()
        assert.equal(noSource.calls.length, 0)
    }
})

for (const language of ["es", "en"]) for (const [feature, entity] of [["category", "Category"], ["category", "SubCategory"], ["client", "Client"]]) test(`quick-create ${entity} renders translated fields, title and actions (${language})`, async () => {
    const tr = await translation(language), client = new QueryClient()
    const lower = entity[0].toLowerCase() + entity.slice(1)
    const component = loader({ ...tr,
        "@/shared/component/modal.component": { Modal: ({ title, children }) => React.createElement("section", { role: "dialog" }, React.createElement("h2", {}, title), children) },
        [`@/feature/${feature}/api/${lower}.api`]: { [`create${entity}API`]() {} },
    })(`src/feature/${feature}/component/create${entity}Modal.component.tsx`)[`Create${entity}Modal`]
    const html = renderToStaticMarkup(React.createElement(QueryClientProvider, { client }, React.createElement(component, { initialDisplayName: "SYNTHETIC", categoryId: 12, onCreated() {}, onClose() {} })))
    assert.ok(html.includes(tr.i18n.t(`${lower}.quickCreate.title`)))
    assert.ok(html.includes(tr.i18n.t("common.save")))
    assert.ok(html.includes(tr.i18n.t(`${lower}.form.${entity === "Client" ? "name" : "displayName"}`)))
    assert.equal(html.includes("textarea"), feature === "category")
    assert.equal(html.includes('type="hidden"'), entity === "SubCategory")
    assert.equal(/(?:category|subCategory|client|common)\.[a-zA-Z]/.test(html), false)
    client.clear()
})

test("new category/subcategory/client stay selected before the empty catalog refetch completes", () => {
    const state = stateHarness()
    let selected
    const componentLoad = loader({
        react: { ...React, useState: state.useState },
        "react-i18next": { useTranslation: () => ({ t: key => key, i18n: { language: "es" } }) },
        "@tanstack/react-query": { useQuery: () => ({ data: { data: [] } }) },
        "@/feature/category/api/category.api": { getCategoriesAPI() {} },
        "@/feature/category/api/subCategory.api": { getSubCategoriesAPI() {} },
        "@/feature/client/api/client.api": { getClientsAPI() {} },
        "@/shared/component/catalogCreatableSelect.component": { CatalogCreatableSelect: "Select" },
        "@/shared/component/formField.component": { FormField: "Field" },
        "@/feature/category/component/createCategoryModal.component": { CreateCategoryModal: "CategoryModal" },
        "@/feature/category/component/createSubCategoryModal.component": { CreateSubCategoryModal: "SubCategoryModal" },
        "@/feature/client/component/createClientModal.component": { CreateClientModal: "ClientModal" },
    })
    const { ProductCategorySelect } = componentLoad("src/feature/product/component/productCategorySelect.component.tsx")
    const render = () => { state.begin(); return all(ProductCategorySelect({ inputId: "subcategory", value: selected, onChange: id => { selected = id } })).filter(node => node.type === "Select").map(node => node.props) }
    assert.equal(render()[1].isDisabled, true)
    const createdCategory = { id: 1, displayName: "FRUTAS CONGELADAS", isActive: true, translations: [] }
    render()[0].renderCreateModal({ onCreated: row => render()[0].onChange(row.id) }).props.onCreated(createdCategory)
    assert.equal(render()[0].value, 1)
    assert.deepEqual(render()[0].options, [{ value: 1, label: "FRUTAS CONGELADAS" }])
    assert.equal(Boolean(render()[1].isDisabled), false)
    const createdSubCategory = { id: 2, categoryId: 1, displayName: "PIÑA", isActive: true, translations: [] }
    const modal = render()[1].renderCreateModal({ onCreated: row => render()[1].onChange(row.id) })
    assert.equal(modal.props.categoryId, 1)
    modal.props.onCreated(createdSubCategory)
    assert.equal(render()[1].value, 2)
    assert.deepEqual(render()[1].options, [{ value: 2, label: "PIÑA" }])
    render()[0].onChange(undefined)
    assert.equal(selected, undefined)
    assert.equal(render()[1].isDisabled, true)
    assert.deepEqual(render()[1].options, [])

    const { ClientSelect } = componentLoad("src/feature/client/component/clientSelect.component.tsx")
    const clientRender = () => { state.begin(); return ClientSelect({ value: selected, onChange: id => { selected = id } }).props }
    const createdClient = { id: 3, name: "COSTCO CANADA", isActive: true }
    clientRender().renderCreateModal({ onCreated: row => clientRender().onChange(row.id) }).props.onCreated(createdClient)
    assert.equal(clientRender().value, 3)
    assert.deepEqual(clientRender().options, [{ value: 3, label: "COSTCO CANADA" }])
})

for (const [feature, entity, queryKey] of [["category", "Category", "categories"], ["category", "SubCategory", "subCategories"], ["client", "Client", "clients"]]) test(`quick-create ${entity} preserves the initial name, invalidates its catalog and selects the saved record`, () => {
    let mutation, defaults
    const invalidated = [], created = [], toasts = []
    const lower = entity[0].toLowerCase() + entity.slice(1)
    const component = loader({
        "react-i18next": { useTranslation: () => ({ t: key => key }) },
        "react-hook-form": { useForm: options => { defaults = options.defaultValues; return { register: () => ({}), handleSubmit: fn => fn, formState: { errors: {} } } } },
        "@tanstack/react-query": { useQueryClient: () => ({ invalidateQueries: ({ queryKey }) => invalidated.push(queryKey) }), useMutation: options => { mutation = options; return { isPending: false } } },
        "sonner": { toast: { success: message => toasts.push(message) } },
        "@/shared/component/modal.component": { Modal: "Modal" },
        [`@/feature/${feature}/api/${lower}.api`]: { [`create${entity}API`]() {} },
    })(`src/feature/${feature}/component/create${entity}Modal.component.tsx`)[`Create${entity}Modal`]
    component({ initialDisplayName: "SYNTHETIC NAME", categoryId: 12, onClose() {}, onCreated: row => created.push(row) })
    assert.equal(defaults[entity === "Client" ? "name" : "displayName"], "SYNTHETIC NAME")
    assert.equal(defaults.categoryId, entity === "SubCategory" ? 12 : undefined)
    const saved = { id: 55 }
    mutation.onSuccess({ message: "Saved", data: saved })
    assert.deepEqual(invalidated, [[queryKey]])
    assert.deepEqual(created, [saved])
    assert.deepEqual(toasts, ["Saved"])
})
