const { test } = require("node:test")
const assert = require("node:assert/strict")
const fs = require("node:fs")
const vm = require("node:vm")
const ts = require("typescript")
const React = require("react")

function transpiled(file, dependencies) {
    const source = ts.transpileModule(fs.readFileSync(file, "utf8"), {
        compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 },
    }).outputText
    const module = { exports: {} }
    vm.runInThisContext(`(function(require,module,exports){${source}\n})`)(
        name => Object.hasOwn(dependencies, name) ? dependencies[name] : require(name), module, module.exports,
    )
    return module.exports
}

const amounts = transpiled("src/feature/quote/util/quoteAmounts.ts", {})
const summary = transpiled("src/feature/quote/util/quotePdfSummary.ts", { "@/feature/quote/util/quoteAmounts": amounts })
const { QuotePdfDocument } = transpiled("src/feature/quote/component/quotePdfDocument.component.tsx", {
    react: { useRef: value => ({ current: value }) },
    "@react-pdf/renderer": Object.fromEntries(["Document", "Page", "View", "Text", "Image"].map(name => [name, name])),
    "react-i18next": { useTranslation: () => ({ t: key => key }) },
    "@/feature/quote/constant/quotePdfDocument.styles": { quotePdfStyles: {} },
    "@/feature/quote/util/quotePdfSummary": summary,
    "@/feature/quote/component/quotePdfPackaging.component": { QuotePdfPackaging: "Packaging" },
    "@/feature/quote/util/quoteAmounts": amounts,
    "@/shared/format/currency": { formatCurrency: value => `$${value.toFixed(2)}` },
})

function text(node) {
    if (Array.isArray(node)) return node.map(text).join(" ")
    if (React.isValidElement(node)) return text(node.props.children)
    return typeof node === "string" || typeof node === "number" ? String(node) : ""
}
const render = (line, options = {}) => text(QuotePdfDocument({ clientName: "ACME", quoteDate: new Date("2026-12-16"), lines: [line], ...options })).replace(/\s+/g, " ")
const line = { productDisplayName: "Pineapple", variantLabel: null, requestedPallets: 3, totalUnits: 45, boxesPerPallet: 3, breakdown: { rawMaterials: [], palletMaterials: [] } }

test("3 pallets of 3 boxes print 9 total boxes, with or without price and in the internal PDF", () => {
    for (const [value, options] of [[line], [{ ...line, finalPrice: 900 }], [{ ...line, totalCost: 900 }, { showCostBreakdown: true }]]) {
        assert.ok(render(value, options).includes(" 9 quote.pdf.document.totalBoxes"))
    }
    assert.ok(render(line).includes(" 3 quote.pdf.document.boxesPerPallet"))
})

test("a saved quote reads its boxes from the production snapshot instead of printing a dash", () => {
    const output = render({ ...line, boxesPerPallet: undefined, breakdown: { ...line.breakdown, production: { boxesPerPallet: 3, bagsPerBox: 5 } } })
    assert.ok(output.includes(" 3 quote.pdf.document.boxesPerPallet"))
    assert.ok(output.includes(" 9 quote.pdf.document.totalBoxes"))
})

test("without boxes per pallet no total is invented", () => {
    const output = render({ ...line, boxesPerPallet: undefined })
    assert.ok(output.includes("- quote.pdf.document.boxesPerPallet"))
    assert.ok(!output.includes("totalBoxes"))
})

test("the total boxes label exists in both languages", () => {
    for (const [language, label] of [["es", "Cajas totales"], ["en", "Total boxes"]]) {
        assert.equal(JSON.parse(fs.readFileSync(`src/shared/i18n/locales/${language}/translation.json`, "utf8")).quote.pdf.document.totalBoxes, label)
    }
})
