const { test } = require("node:test")
const assert = require("node:assert/strict")
const fs = require("node:fs")
const path = require("node:path")
const vm = require("node:vm")
const ts = require("typescript")
const React = require("react")
const { renderToStaticMarkup } = require("react-dom/server")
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

for (const language of ["es", "en"]) test(`Zod v4's empty and short string errors keep the same code/message but show different notices (${language})`, async () => {
    const { z } = require("zod"), { zodResolver } = require("@hookform/resolvers/zod")
    const tr = await translation(language)
    const { MissingFieldsNotice } = loader(tr)("src/shared/component/missingFieldsNotice.component.tsx")
    const schema = z.object({ changeReason: z.string().trim().min(3) })
    const errors = []
    for (const value of ["", "A", "   "]) {
        const result = await zodResolver(schema)({ changeReason: value }, {}, { fields: { changeReason: { ref: { name: "changeReason", value } } }, shouldUseNativeValidation: false })
        errors.push(result.errors.changeReason)
        const label = tr.i18n.t("laborTemplate.changeReason")
        const detail = tr.i18n.t("errors.zod.minimumCharacters", { minimum: 3 })
        const text = tr.i18n.t("common.missingToSave", { fields: value.trim() ? `${label} (${detail})` : label })
        const html = renderToStaticMarkup(React.createElement(MissingFieldsNotice, { errors: result.errors, labels: { changeReason: label }, show: true }))
        assert.ok(html.includes(text), html)
        assert.equal(html.includes(detail), value.trim() !== "")
    }
    assert.equal(errors[0].type, "too_small")
    assert.equal(errors[1].type, "too_small")
    assert.equal(errors[0].message, errors[1].message)
    assert.equal(errors[0].ref.value, "")
    assert.equal(errors[1].ref.value, "A")
    const { getFieldErrorMessage } = loader(tr)("src/shared/i18n/getFieldErrorMessage.ts")
    assert.equal(getFieldErrorMessage(tr.i18n.t.bind(tr.i18n), errors[1]), tr.i18n.t("errors.zod.minimumCharacters", { minimum: 3 }))
})

test("confirmation provider resolves accepted/cancelled requests, queues them and cancels outstanding promises on unmount", async () => {
    const state = stateHarness()
    let unmount
    const { ConfirmProvider } = loader({
        react: { ...React, useState: state.useState, useRef: initial => state.useState(() => ({ current: initial }))[0], useCallback: fn => fn, useEffect: effect => { unmount ??= effect() } },
    })("src/shared/component/confirmDialog.component.tsx")
    const render = () => { state.begin(); return ConfirmProvider({ children: "Screen" }) }
    const confirm = render().props.value
    const first = confirm({ title: "First", message: "Discard?", tone: "danger" })
    const second = confirm({ title: "Second", message: "Recalculate?" })
    let secondResolved = false
    second.then(() => { secondResolved = true })
    let dialog = all(render()).find(node => node.props?.options)
    assert.equal(dialog.props.options.title, "First")
    dialog.props.onResult(false)
    assert.equal(await first, false)
    assert.equal(secondResolved, false)
    dialog = all(render()).find(node => node.props?.options)
    assert.equal(dialog.props.options.title, "Second")
    dialog.props.onResult(true)
    assert.equal(await second, true)
    assert.equal(all(render()).some(node => node.props?.options), false)
    const third = render().props.value({ title: "Third", message: "Leave?" })
    unmount()
    assert.equal(await third, false)
})

test("deactivation waits for its confirmation; cancellation does not mutate and activation needs no dialog", async () => {
    const calls = [], requests = []
    let resolve
    const { useStatusToggle } = loader({
        "react-i18next": { useTranslation: () => ({ t: key => key }) },
        "@/shared/hook/useConfirm": { useConfirm: () => options => { requests.push(options); return new Promise(answer => { resolve = answer }) } },
        "@tanstack/react-query": { useQueryClient: () => ({}), useMutation: () => ({ isPending: false, mutate: values => calls.push(values) }) },
    })("src/shared/hook/useStatusToggle.ts")
    const { toggle } = useStatusToggle({ mutationFn() {}, invalidateKey: "catalog" })
    let pending = toggle(3, "Synthetic", true)
    assert.deepEqual(calls, [])
    assert.equal(requests[0].tone, "danger")
    resolve(false)
    await pending
    assert.deepEqual(calls, [])
    pending = toggle(3, "Synthetic", true)
    resolve(true)
    await pending
    assert.deepEqual(calls, [{ id: 3, isActive: false }])
    await toggle(4, "Synthetic", false)
    assert.equal(requests.length, 2)
    assert.deepEqual(calls[1], { id: 4, isActive: true })
})

test("saving Planta 2 / PM pre-fills a new labor line but never overrides an existing line", async () => {
    const descriptor = Object.getOwnPropertyDescriptor(global, "localStorage")
    const storage = new Map(), state = stateHarness()
    Object.defineProperty(global, "localStorage", { configurable: true, value: { getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value) } })
    const savedLine = { code: "L2PM", displayName: "Synthetic line", plantName: "Planta 2", shift: "PM", positions: [{ code: "L2PM001", jobTitle: "Synthetic" }], isActive: true, revision: 1 }
    try {
        const tr = await translation("es")
        const { LaborLinesPage } = loader({ ...tr,
            "@/shared/hook/useConfirm": { useConfirm: () => async () => true },
            "@/shared/hook/useUnsavedChangesWarning": { useUnsavedChangesWarning() {} },
            react: { ...React, useState: state.useState, useRef: initial => state.useState({ current: initial })[0] },
            "@tanstack/react-query": { useQueryClient: () => ({ invalidateQueries() {} }), useQuery: () => ({ data: [] }),
                useMutation: options => ({ isPending: false, mutate: async values => { const result = await options.mutationFn(values); options.onSuccess(result, values) } }) },
            "@/shared/auth/usePermission": { usePermission: () => ({ hasPermission: () => true }) },
            "@/feature/rawMaterialTransformation/api/laborTemplate.api": { getLaborLinesAPI() {}, saveLaborLineAPI: async values => ({ message: "Saved", data: values }) },
            "@/feature/rawMaterialTransformation/component/laborLineForm.component": { LaborLineForm: "LineForm" },
        })(prefix + "page/laborLines.page.tsx")
        const render = () => { state.begin(); return all(LaborLinesPage()) }
        render().find(node => node.props?.children === tr.i18n.t("laborTemplate.addLine")).props.onClick()
        assert.equal(storage.size, 0)
        await render().find(node => node.type === "LineForm").props.onSave(savedLine)
        assert.equal(storage.get("legumex.remember.laborLine.plantName"), "Planta 2")
        assert.equal(storage.get("legumex.remember.laborLine.shift"), "PM")
        let defaults
        const { LaborLineForm } = loader({ ...tr,
            react: { ...React, useEffect() {}, useState: initial => [typeof initial === "function" ? initial() : initial, () => {}] },
            "react-hook-form": {
                useForm: options => { defaults = options.defaultValues; return { control: {}, register: name => ({ name }), formState: { errors: {}, isSubmitted: false }, handleSubmit: fn => fn } },
                useFieldArray: () => ({ fields: [], append() {}, remove() {} }), useWatch: () => [],
            },
        })(prefix + "component/laborLineForm.component.tsx")
        const newLine = { ...savedLine, code: "", plantName: "Planta 1 / Tejar", shift: "AM", positions: [] }
        LaborLineForm({ line: newLine, isSaving: false, onSave() {} })
        assert.equal(defaults.plantName, "Planta 2")
        assert.equal(defaults.shift, "PM")
        const existing = { ...savedLine, code: "OLD", plantName: "Planta 3", shift: "AM" }
        LaborLineForm({ line: existing, isSaving: false, onSave() {} })
        assert.equal(defaults.plantName, "Planta 3")
        assert.equal(defaults.shift, "AM")
    } finally {
        if (descriptor) Object.defineProperty(global, "localStorage", descriptor)
        else delete global.localStorage
    }
})

test("the line capacity form confirms changed values before saving and cancellation is not a successful submit", async () => {
    let approve = false, confirmationCount = 0, submit
    const saved = [], value = { capacityLbPerHour: 2400, inputState: "frozen", isActive: true }
    const tr = await translation("es")
    const { LineCapacityForm } = loader({ ...tr,
        react: { ...React, useState: initial => [initial, () => {}], useEffect() {} },
        "@/shared/hook/useConfirm": { useConfirm: () => async ({ message }) => { confirmationCount++; assert.ok(message.includes("4")); return approve } },
        "@/shared/hook/useUnsavedChangesWarning": { useUnsavedChangesWarning() {} },
        "react-router-dom": { ...require("react-router-dom"), useSearchParams: () => [new URLSearchParams()] },
        "@tanstack/react-query": { useQuery: () => ({}) },
        "@/feature/rawMaterialTransformation/api/lineCapacity.api": {},
        "@/feature/rawMaterialTransformation/api/unprocessedRawMaterial.api": {},
        "@/feature/rawMaterialTransformation/api/transformationConfiguration.api": {},
        "@/feature/rawMaterialTransformation/hook/useUnprocessedRawMaterialSearch": { useUnprocessedRawMaterialSearch: () => ({ options: [] }) },
        "react-hook-form": { useForm: () => ({ register: name => ({ name }), formState: { errors: {} }, getValues() {}, handleSubmit: fn => { submit = () => fn(value); return submit } }), useWatch: ({ name }) => value[name] },
    })(prefix + "page/editLineCapacity.page.tsx")
    const capacity = { id: 8, revision: 1, source: { id: 3, code: "PIN-RAW", displayName: "Synthetic" }, template: { id: 1 }, stage: "freezing", capacityLbPerHour: 2200, inputState: "frozen", isActive: true, transformationCount: 4 }
    LineCapacityForm({ capacity, isSaving: false, onSubmit: values => saved.push(values) })
    await assert.rejects(submit(), /confirmation cancelled/)
    assert.equal(saved.length, 0)
    approve = true
    await submit()
    assert.equal(saved.length, 1)
    value.capacityLbPerHour = 2200
    LineCapacityForm({ capacity, isSaving: false, onSubmit: values => saved.push(values) })
    await submit()
    assert.equal(confirmationCount, 2)
})

test("frontend confirmation calls all use the shared asynchronous dialog", () => {
    function inspect(directory) {
        for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
            const file = path.join(directory, entry.name)
            if (entry.isDirectory()) { inspect(file); continue }
            if (!/\.tsx?$/.test(file)) continue
            const source = ts.createSourceFile(file, fs.readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true)
            function visit(node) {
                if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression)) {
                    assert.notEqual(node.expression.getText(source), "window.confirm", file)
                }
                ts.forEachChild(node, visit)
            }
            visit(source)
        }
    }
    inspect("src")
})
