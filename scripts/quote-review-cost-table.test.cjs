const { test } = require("node:test")
const assert = require("node:assert/strict")
const fs = require("node:fs")
const path = require("node:path")
const vm = require("node:vm")
const ts = require("typescript")
const React = require("react")
const { renderToStaticMarkup } = require("react-dom/server")

// Tabla detallada de costos de la revisión gerencial (2026-12-04): mismas filas que la hoja técnica.
function load(file) {
    const module = { exports: {} }
    const source = ts.transpileModule(fs.readFileSync(file, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } }).outputText
    const localRequire = name => {
        if (name === "react-i18next") return { useTranslation: () => ({ t: key => key, i18n: { language: "es" } }) }
        if (name.startsWith("@/")) return load(path.join("src", name.slice(2) + ".ts"))
        return require(name)
    }
    vm.runInThisContext(`(function(require,module,exports){${source}\n})`, { filename: file })(localRequire, module, module.exports)
    return module.exports
}
const { QuoteCostTable: QuoteReviewCostTable } = load("src/feature/quote/component/quoteCostTable.component.tsx")
const technical = { kind: "fixed", quoteId: 3, totalPounds: 1000, totalCost: 650, rows: [
    { rubro: "Materia Prima", code: "MP-1", name: "Piña", resourceType: "Lista de Materiales", quantity: 2222.2222, unit: "LBS", currency: "USD", unitCost: 0.2375, finishedUnits: 1000, finishedUnit: "LBS", rate: null, usdPerPound: 0.5277777 },
    { rubro: "Mano De Obra Directa", code: "T-REC", name: "Recorte", resourceType: "Recurso Humano", quantity: 1, unit: "HH", currency: "GTQ", unitCost: 993.14, finishedUnits: 2000, finishedUnit: "LBS", rate: 7.65, emphasis: true, usdPerPound: 0.1222223 },
] }

test("without profit it shows the cost rows, the total and asks to calculate the profit", () => {
    const html = renderToStaticMarkup(React.createElement(QuoteReviewCostTable, { technical, profit: null }))
    for (const text of ["Materia Prima", "MP-1", "T-REC", "Q993.14", "7.65", "quote.costTable.footer.cost", "quote.costTable.footer.noProfit", "$650.00"]) assert.ok(html.includes(text), text)
    assert.ok(!html.includes("quote.costTable.footer.finalPrice"))
})

test("with the calculated profit it closes with profit and final price (per pound and order)", () => {
    const profit = { kind: "fixed", quoteId: 3, productDisplayName: "Piña", totalCost: 650, netPounds: 1000, profitPerPound: 0.35, profitTotal: 350, finalPrice: 1000 }
    const html = renderToStaticMarkup(React.createElement(QuoteReviewCostTable, { technical, profit }))
    for (const text of ["quote.costTable.footer.profit", "quote.costTable.footer.finalPrice", "$0.35", "$350.00", "$1,000.00", "quote.costTable.kpi.finalPrice"]) assert.ok(html.includes(text), text)
})

test("the review page loads the breakdown once and keeps the classic view as fallback", () => {
    const page = fs.readFileSync("src/feature/quoteReview/page/quoteReviewDetail.page.tsx", "utf8")
    assert.match(page, /queryKey: \["quoteReviewTechnical", orderId\]/)
    const card = fs.readFileSync("src/feature/quoteReview/component/quoteReviewLineCard.component.tsx", "utf8")
    assert.match(card, /technical\?\.rows\s*\n?\s*\? <QuoteCostTable/)
    assert.match(card, /<QuoteResultCard result=\{line\}/)
})
