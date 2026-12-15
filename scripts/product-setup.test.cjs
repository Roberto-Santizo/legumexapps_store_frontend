const { test } = require("node:test")
const assert = require("node:assert/strict")
const fs = require("node:fs")
const path = require("node:path")
const vm = require("node:vm")
const ts = require("typescript")

// Recorrido guiado del producto (2026-12-03): pasos, textos y piezas que lo componen.
function load(file) {
    const module = { exports: {} }
    const source = ts.transpileModule(fs.readFileSync(file, "utf8"), {
        compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
    }).outputText
    const localRequire = name => {
        if (name.startsWith("@/")) return load(path.join("src", name.slice(2) + ".ts"))
        return require(name)
    }
    vm.runInThisContext(`(function(require,module,exports){${source}\n})`, { filename: file })(localRequire, module, module.exports)
    return module.exports
}
const read = file => fs.readFileSync(file, "utf8")
const locale = lang => JSON.parse(read(`src/shared/i18n/locales/${lang}/translation.json`))

const SAMPLE = {
    productId: 1, displayName: "Bolsa Piña Mix", supplyRoute: "warehouse", setupStatus: "draft", isJuice: false, hasImportedRawMaterial: true,
    complete: false, currentStep: "repacking",
    steps: ["product", "presentation", "rawMaterials", "ingredients", "packaging", "repacking", "summary"].map(key => ({ key, status: key === "repacking" ? "pending" : "done", issues: [] })),
    rawMaterials: [
        { id: 1, rawMaterialId: 10, code: "PCS-PIN", displayName: "Piña", poundsPerBox: 6, percentage: 60, origin: "plant", isActive: true, transformation: { id: 5, revision: 3, sourceCode: "PIN-F", sourceName: "Piña fresca" } },
        { id: 2, rawMaterialId: 11, code: "PCI-PIN", displayName: "Piña importada", poundsPerBox: 4, percentage: 40, origin: "imported", isActive: true, transformation: null },
    ],
    ingredientCount: 0,
    variants: [{ id: 1, skuCode: "SKU-1", presentation: { id: 3, displayLabel: "Bolsa 1 lb", netWeightGrams: 453.59 }, defaultFulfillmentRoute: "warehouse",
        fulfillmentRoute: "warehouse", fulfillmentSource: "sku", packaging: { unit: 1, intermediate: 1, pallet: 0, usesPalletKit: true },
        repacking: { status: "missing", code: "repacking_capacity_missing" } }],
}

test("the setup response schema accepts the backend shape with PCS/PCI trace and repacking states", () => {
    const { productSetupSchema, PRODUCT_SETUP_STEPS } = load("src/feature/product/schema/productSetup.schema.ts")
    assert.deepEqual([...PRODUCT_SETUP_STEPS], ["product", "presentation", "rawMaterials", "ingredients", "packaging", "repacking", "summary"])
    const parsed = productSetupSchema.parse(SAMPLE)
    assert.equal(parsed.rawMaterials[0].transformation.revision, 3)
    assert.equal(parsed.variants[0].repacking.status, "missing")
    assert.throws(() => productSetupSchema.parse({ ...SAMPLE, currentStep: "shipping" }))
})

test("create schema accepts the supply route; the create page requires it and continues at step 2", () => {
    const { createProductSchema } = load("src/feature/product/schema/product.schema.ts")
    assert.equal(createProductSchema.parse({ subCategoryId: 1, clientId: 7, displayName: "Piña", supplyRoute: "warehouse" }).supplyRoute, "warehouse")
    assert.throws(() => createProductSchema.parse({ subCategoryId: 1, clientId: 7, displayName: "Piña", supplyRoute: "ship" }))
    const page = read("src/feature/product/page/createProduct.page.tsx")
    assert.match(page, /SupplyRouteChoice/)
    assert.match(page, /supplyRoute: z\.enum\(FULFILLMENT_ROUTES/)
    assert.match(page, /edit\?step=rawMaterials/)
})

test("the edit page is the step-by-step flow reusing the existing sections", () => {
    const page = read("src/feature/product/page/editProduct.page.tsx")
    for (const piece of ["ProductSetupStepper", "ProductRawMaterialSection", "ProductIngredientSection", "ProductVariantSection", "ProductVariantUnitMaterialSection",
        "ProductVariantIntermediateMaterialSection", "ProductVariantPalletMaterialSection", "ProductRepackingStep", "ProductSetupSummary", "useSearchParams", "useIsMutating"]) {
        assert.ok(page.includes(piece), piece)
    }
    // Un PCT solo ofrece materia prima de planta y el SKU nuevo hereda la forma de surtido elegida al inicio.
    assert.match(page, /origin=\{supplyRoute === "direct" \? "plant" : undefined\}/)
    assert.match(page, /defaultFulfillmentRoute=\{product\.supplyRoute \?\? undefined\}/)
    // La forma de surtido ya se eligió en el paso 1: el SKU no la vuelve a pedir.
    assert.match(read("src/feature/product/component/productVariantSection.component.tsx"), /\{!routeFromProduct && <><div className="sm:col-span-2">/)
    // Ingredientes es opcional: sin ninguno, primero pregunta si lleva y deja continuar sin agregar.
    assert.match(page, /ingredientCount === 0 && !addingIngredients/)
    assert.match(page, /id="ingredients-none" onClick=\{\(\) => goTo\(next\)\}/)
    // Los pasos que no aplican (reempaque en un PCT) no se muestran ni se numeran.
    assert.match(page, /steps=\{visibleSteps\}/)
    assert.match(page, /total: visibleSteps\.length/)
    assert.match(read("src/feature/product/page/createProduct.page.tsx"), /key === "repacking" && supplyRoute === "direct"/)
    // Los pasos que no aplican (reempaque en un PCT) se saltan al avanzar.
    assert.match(page, /status !== "not_applicable"/)
})

test("repacking picks the SKU's main line with a searchable select and reuses the line + SKU yield", () => {
    const step = read("src/feature/product/component/productRepackingStep.component.tsx")
    // Línea con buscador, no un select sin búsqueda; ya no se guarda por presentación ni como provisional
    // (la marca provisional solo se sigue mostrando para los rendimientos de respaldo anteriores).
    assert.match(step, /<SearchableSelect inputId="setupRepackingTemplate"/)
    assert.doesNotMatch(step, /createRepackingCapacityAPI|presentationId|setupRepackingProvisional/)
    // Rendimiento de línea + SKU: si existe solo se marca como principal; si no, se crea con las lb/h escritas.
    assert.match(step, /getLineCapacitiesForSkuAPI\(sku\)/)
    assert.match(step, /updateLineCapacityAPI\(existing\.id, \{ expectedVersion: existing\.revision, capacityLbPerHour: existing\.capacityLbPerHour, isPrimary: true, isActive: true \}\)/)
    assert.match(step, /createLineCapacityAPI\(parsed\.data\)/)
    assert.match(step, /isPrimary: true, isActive: true/)
    assert.match(step, /\{templateId != null && !existing && </)
    assert.match(step, /transformationSettings:create"\) && hasPermission\("transformationSettings:edit"\)/)
    for (const lang of ["es", "en"]) {
        const repacking = JSON.parse(read(`src/shared/i18n/locales/${lang}/translation.json`)).productSetup.repacking
        for (const key of ["configureTitle", "configureHint", "change", "line", "lineSearch", "lineRequired", "withCapacity", "existingCapacity", "alreadyPrimary", "capacityMissing", "capacity", "capacityRequired"]) {
            assert.ok(repacking[key], `${lang} productSetup.repacking.${key}`)
        }
    }
})

test("the repacking action matches what is missing and the summary never says complete with pending steps", () => {
    const step = read("src/feature/product/component/productRepackingStep.component.tsx")
    // Sin tipo de cambio se va a capturarlo; elegir otra línea no lo resuelve.
    assert.match(step, /repacking\.code === "repacking_rate_required"/)
    assert.match(step, /to="\/admin\/production-parameters\/exchange-rate">\{t\("productSetup\.repacking\.setRate"\)\}/)
    assert.match(step, /LINE_ISSUES = new Set\(\["repacking_capacity_missing", "repacking_line_ambiguous", "repacking_template_unavailable"\]\)/)
    // La línea que ya es principal no ofrece un Guardar deshabilitado: solo Cerrar.
    assert.match(step, /alreadyPrimary\s*\?\s*<Button type="button" variant="secondary" onClick=\{onClose\}>\{t\("common\.close"\)\}/)
    const summary = read("src/feature/product/component/productSetupSummary.component.tsx")
    assert.match(summary, /finished && pending\.length > 0\s*\?\s*<p role="status"[^>]*>\{t\("productSetup\.summary\.finishedWithPending"\)\}/)
    for (const lang of ["es", "en"]) {
        const setup = JSON.parse(read(`src/shared/i18n/locales/${lang}/translation.json`)).productSetup
        assert.ok(setup.repacking.setRate && setup.summary.finishedWithPending && setup.issues.repacking_line_ambiguous, lang)
    }
})

test("finishing the product returns to the product list", () => {
    assert.match(read("src/feature/product/component/productSetupSummary.component.tsx"), /navigate\("\/admin\/products"\)/)
})

test("drafts are flagged in the product list", () => {
    assert.match(read("src/feature/product/component/productTable.component.tsx"), /setupStatus === "draft"/)
})

test("every step, status and issue has Spanish and English text", () => {
    const codes = ["no_supply_route", "no_raw_materials", "percentage_not_100", "imported_in_direct", "no_sku", "missing_unit",
        "missing_pallet", "repacking_capacity_missing", "repacking_template_unavailable", "repacking_rate_required", "presentation_missing_net_weight"]
    for (const lang of ["es", "en"]) {
        const block = locale(lang).productSetup
        for (const key of SAMPLE.steps.map(step => step.key)) {
            assert.ok(block.steps[key], `${lang} steps.${key}`)
            assert.ok(block.descriptions[key], `${lang} descriptions.${key}`)
        }
        for (const status of ["done", "pending", "optional", "not_applicable"]) assert.ok(block.status[status], `${lang} status.${status}`)
        for (const code of codes) assert.ok(block.issues[code], `${lang} issues.${code}`)
        for (const route of ["direct", "warehouse"]) assert.ok(block.supplyRoute.options[route].title, `${lang} supplyRoute.${route}`)
    }
})
