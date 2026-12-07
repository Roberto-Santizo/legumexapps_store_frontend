const { test } = require("node:test")
const assert = require("node:assert/strict")
const fs = require("node:fs")
const path = require("node:path")
const vm = require("node:vm")
const ts = require("typescript")

// Precio por caja (2026-12-04): precio ÷ (palets × cajas por palet), en el resultado y en el PDF.
function load(file) {
    const module = { exports: {} }
    const source = ts.transpileModule(fs.readFileSync(file, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText
    vm.runInThisContext(`(function(require,module,exports){${source}\n})`, { filename: file })(name => require(name), module, module.exports)
    return module.exports
}
const { pricePerBox } = load("src/feature/quote/util/quoteAmounts.ts")
const line = (overrides = {}) => ({ requestedPallets: 1, boxesPerPallet: 10, totalCost: 100, breakdown: {}, ...overrides })

test("1 pallet of $100 with 10 boxes per pallet = $10 per box, and it scales with the quantity", () => {
    assert.equal(pricePerBox(line()), 10)
    assert.equal(pricePerBox(line({ requestedPallets: 20, totalCost: 2000 })), 10)
})

test("uses the approved final price when there is one", () => {
    assert.equal(pricePerBox(line({ finalPrice: 150 })), 15)
})

test("saved quotes read boxes per pallet from the production snapshot; without data there is no per-box price", () => {
    assert.equal(pricePerBox(line({ boxesPerPallet: undefined, breakdown: { production: { boxesPerPallet: 544 } }, totalCost: 2176 })), 4)
    assert.equal(pricePerBox(line({ boxesPerPallet: undefined })), null)
    assert.equal(pricePerBox({ requestedPallets: 1, boxesPerPallet: 10, breakdown: {} }), null) // representante sin precio
})

test("the per-box price is shown in the quote result and in the PDF", () => {
    assert.match(fs.readFileSync("src/feature/quote/component/quoteResultCard.component.tsx", "utf8"), /site\.quoteRequest\.result\.perBox/)
    assert.match(fs.readFileSync("src/feature/quote/component/quotePdfDocument.component.tsx", "utf8"), /quote\.pdf\.document\.perBox/)
})
