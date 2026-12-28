const { test } = require("node:test")
const assert = require("node:assert/strict")
const fs = require("node:fs")

// Hoja técnica de costos (2026-12-04): botón junto al PDF del cotizador interno, solo con quotes:technicalSheet.
const read = file => fs.readFileSync(file, "utf8")

test("the button only exists for users with the technical-sheet permission and downloads the server file", () => {
    const button = read("src/feature/quote/component/technicalSheetButton.component.tsx")
    assert.match(button, /if \(!hasPermission\("quotes:technicalSheet"\) \|\| !lines\.length\) return null/)
    assert.match(button, /lines\.length === 1 \? download\.mutate\(lines\[0\]\.input\) : setChoosing\(true\)/)
    const api = read("src/feature/quote/api/technicalSheet.api.ts")
    assert.match(api, /api\.post<Blob>\("\/technical-sheets", input, \{ responseType: "blob" \}\)/)
})

test("it sits next to the quote PDF in the internal quoter and does not wait for the profit", () => {
    const page = read("src/feature/quote/page/adminQuoteCalculator.page.tsx")
    assert.match(page, /\{adminOrder\.canSendClientDocument && <QuotePdfButton/)
    assert.match(page, /<TechnicalSheetButton lines=\{quotedLines\.flatMap/)
    assert.match(page, /adminOrder\.inputOf\(line\)/)
})

test("texts exist in Spanish and English", () => {
    for (const lang of ["es", "en"]) {
        const block = JSON.parse(read(`src/shared/i18n/locales/${lang}/translation.json`)).technicalSheet
        for (const key of ["button", "pending", "chooseTitle", "chooseHint", "lineDetail"]) assert.ok(block[key], `${lang}.${key}`)
    }
})

// Cotizaciones guardadas (2026-12-28): la misma hoja por cada cotización, armada en el servidor con lo que congeló.
test("each saved quote offers its technical sheet next to the production sheet, with the same permissions as the server", () => {
    const button = read("src/feature/quote/component/savedQuoteTechnicalSheetButton.component.tsx")
    assert.match(button, /if \(!hasPermission\("quotes:view"\) \|\| !hasPermission\("quotes:technicalSheet"\)\) return null/)
    assert.match(button, /mutationFn: \(\) => downloadSavedQuoteTechnicalSheetAPI\(quoteId\)/)
    assert.match(button, /onSuccess: \(\{ blob, fileName \}\) => downloadBlob\(blob, fileName\)/)
    const api = read("src/feature/quote/api/technicalSheet.api.ts")
    assert.match(api, /api\.get<Blob>\(`\/technical-sheets\/quotes\/\$\{quoteId\}`, \{ responseType: "blob" \}\)/)
    const page = read("src/feature/quote/page/adminQuote.page.tsx")
    assert.match(page, /<QuoteProductionButton lines=\{\[quote\]\}[^\n]*\/>\s*<SavedQuoteTechnicalSheetButton quoteId=\{quote\.id\} \/>/)
})
