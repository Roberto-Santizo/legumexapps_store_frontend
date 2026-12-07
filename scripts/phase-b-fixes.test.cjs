const { test } = require("node:test")
const assert = require("node:assert/strict")
const fs = require("node:fs")
const path = require("node:path")
const vm = require("node:vm")
const ts = require("typescript")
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

const React = require("react")
const all = tree => !tree || typeof tree !== "object" ? [] : [tree, ...[].concat(tree.props?.children ?? []).flat(Infinity).flatMap(all)]
const base = "src/feature/rawMaterialTransformation/"
test("presentation choices disable every occupied ID, including inactive SKU reservations", () => {
    const { PresentationSelect } = loader({ react: { ...React, useState: initial => [initial, () => {}] }, "react-i18next": { useTranslation: () => ({ t: key => key }) },
        "@tanstack/react-query": { useQuery: () => ({ data: { data: [5, 6, 7].map(id => ({ id, displayLabel: `P${id}` })) } }) },
        "@/feature/presentation/api/presentation.api": {}, "@/feature/presentation/component/createPresentationModal.component": {},
    })("src/feature/presentation/component/presentationSelect.component.tsx")
    const changes = []
    const tree = PresentationSelect({ value: undefined, onChange: value => changes.push(value), disabledPresentationIds: [5, 7] })
    const select = all(tree).find(node => node.props.isOptionDisabled)
    assert.deepEqual(select.props.options.map(option => [option.value, select.props.isOptionDisabled(option)]), [[5, true], [6, false], [7, true]])
    select.props.onChange({ value: 5 }); assert.deepEqual(changes, [])
    select.props.onChange({ value: 6 }); assert.deepEqual(changes, [6])
})
test("SKU copy cannot submit reserved presentations, while loading, or after a lookup failure", () => {
    let selection = { skuCode: "NEW", presentationId: 5 }, query = { data: { data: { productVariants: [{ isActive: true, sizePresentation: { id: 5 } }, { isActive: false, sizePresentation: { id: 7 } }] } }, isFetching: false, isError: false }
    const { DuplicateProductVariantModal } = loader({ react: { ...React, useRef: value => ({ current: value }) }, "react-i18next": { useTranslation: () => ({ t: key => key }) },
        "react-hook-form": { useForm: () => ({ control: {}, formState: { errors: {} }, watch: () => selection, register: () => ({}), handleSubmit: () => () => {}, setError() {} }), Controller: "Controller" },
        "@tanstack/react-query": { useQueryClient: () => ({}), useQuery: () => query, useMutation: () => ({ isPending: false }) },
        "../api/product.api": {}, "../api/productVariant.api": {}, "@/shared/i18n/showErrorToast": {},
        "@/feature/presentation/component/presentationSelect.component": {},
    })("src/feature/product/component/duplicateProductVariantModal.component.tsx")
    const render = () => all(DuplicateProductVariantModal({ variant: { id: 4, productId: 1, presentationId: 5, skuCode: "OLD" }, onClose() {} })).find(node => node.props.type === "submit")
    assert.equal(render().props.disabled, true)
    selection = { ...selection, presentationId: 7 }; assert.equal(render().props.disabled, true)
    selection = { ...selection, presentationId: 6 }; assert.equal(render().props.disabled, false)
    query = { ...query, isFetching: true }; assert.equal(render().props.disabled, true)
    query = { ...query, isFetching: false, isError: true }; assert.equal(render().props.disabled, true)
})
test("paste preflight lists the exact old and new job title without changing input rows", () => {
    const { pasteTemplatePositions } = loader()(base + "util/laborClipboard.ts")
    const old = { code: "A001", jobTitle: "LAVADOR DE MP/COMODIN RPM", salaryMonthlyGtq: 2921.9, bonusMonthlyGtq: 250, isActive: true, applicableBenefitCodes: ["BONO"] }
    const result = pasteTemplatePositions("A001\tLAVADOR\t3000\t250", [old], ["BONO"])
    assert.deepEqual(result.titleChanges, [{ code: "A001", from: "LAVADOR DE MP/COMODIN RPM", to: "LAVADOR" }])
    assert.equal(old.jobTitle, "LAVADOR DE MP/COMODIN RPM")
    assert.deepEqual(pasteTemplatePositions("A001\tLAVADOR DE MP/COMODIN RPM\t3000\t250", [old], ["BONO"]).titleChanges, [])
})
test("Spanish selector guidance uses singular wording and rate/raw-material labels remain distinct in ES and EN", () => {
    for (const language of ["es", "en"]) {
        const data = require(`../src/shared/i18n/locales/${language}/translation.json`)
        assert.notEqual(data.transformationOperation.source, data.transformationOperation.sourceMaterial)
        assert.ok(data.laborClipboard.renameMessage_one.includes("{{changes}}"))
        if (language === "es") { assert.match(data.common.selectA11y.inputSearch, /Escribe.*presiona/); assert.ok(!/Escrib\u00ed|presion\u00e1/.test(data.common.selectA11y.inputSearch)) }
    }
})
