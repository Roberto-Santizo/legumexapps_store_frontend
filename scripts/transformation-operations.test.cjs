const { test } = require("node:test")
const assert = require("node:assert/strict")
const fs = require("node:fs")
const path = require("node:path")
const vm = require("node:vm")
const ts = require("typescript")
const React = require("react")
const { renderToStaticMarkup } = require("react-dom/server")
const { MemoryRouter, Routes, Route } = require("react-router-dom")
const { useForm } = require("react-hook-form")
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
const configuration = { id: 1, revision: 1, displayName: "Synthetic banana", sourceCode: "BAN-RAW", sourceName: "Raw banana", targetCode: "BAN-FROZEN", targetName: "Frozen banana", targetState: "frozen", isActive: true,
    // Lb/h y estado de medida llegan resueltos desde el catálogo "Rendimientos por línea".
    stages: [{ stage: "reception", templateId: 1, inputState: "raw_material", capacityLbPerHour: 20000, conversionPercentage: 45, capacityId: 11, capacityRevision: 1 },
        { stage: "washing", templateId: 1, inputState: "washed", capacityLbPerHour: 1000, conversionPercentage: 80, capacityId: 12, capacityRevision: 1 }] }
// Rendimientos por línea (2026-12-14): línea (plantilla) + SKU de salida, en libras de ese SKU.
const lineCapacity = (id, templateId, capacityLbPerHour, skuCode = "BAN-FROZEN", isPrimary = false) => ({ id, skuCode, skuName: "FROZEN BANANA", skuKind: "processed",
    template: { id: templateId, code: templateId === 1 ? "RMP" : "MOD-1REM2A", displayName: "Reception", isActive: true, lineCode: templateId === 1 ? "1RMPA" : "1REM2A", lineName: "Line 1", shift: "AM" },
    capacityLbPerHour, isPrimary, isActive: true, revision: 1, updatedAt: "2026-11-25T15:00:00.000Z", transformationCount: 2 })
const capacities = [lineCapacity(11, 1, 800), lineCapacity(12, 2, 1000, "PTC-MANGO-6X48", true)]
// Reempaque general de prueba: Q800/h ÷ 1,000 lb/h = Q0.8/lb = USD 0.1/lb con la tasa 8 de las opciones.
const repacking = { id: 5, template: { id: 1, code: "REEMPAQUE", displayName: "Reempaque", isActive: true, lineName: "Line 1", hourlyCostGtq: 800 }, presentation: null,
    capacityLbPerHour: 1000, isProvisional: true, isActive: true, revision: 1, updatedAt: "2026-11-27T15:00:00.000Z" }
const options = { configurations: [configuration], rate: { revision: 1, gtqPerUsd: 8, rateDate: "2026-01-01", source: "Synthetic rate" },
    templates: [{ id: 1, code: "RMP", displayName: "Reception", revision: 3, hourlyCostGtq: 1454, lineName: "Line 1", shift: "AM" }] }
const load = loader()
const source = { id: 3, code: "BAN-RAW", displayName: "RAW BANANA", costPerPound: 0.3, yieldPercentage: 45, transformationCount: 2, updatedAt: "2026-11-23T15:00:00.000Z" }
const util = load("src/feature/rawMaterialTransformation/util/transformationOperation.ts")
const schemas = load("src/feature/rawMaterialTransformation/schema/transformationOperation.schema.ts")
const transformation = load("src/feature/rawMaterialTransformation/schema/rawMaterialTransformation.schema.ts")
// Transformación de MP = ruta + costo (2026-12-29): etapas de la ruta del producto y datos de la MP procesada.
const formValues = (overrides = {}) => ({ unprocessedCode: "BAN-RAW", unprocessedName: "RAW BANANA", processedCode: "BAN-FROZEN", processedName: "FROZEN BANANA", processedNameEn: "",
    ingredientType: "fruit", targetState: "frozen", stages: [{ stage: "reception", templateId: 1 }, { stage: "trimming", templateId: 2 }],
    inputCostPerPound: 0.3, freightPerPound: 0.05, yieldPercentage: 45, costs: [], ...overrides })

for (const language of ["es", "en"]) test(`repacking distinguishes loading, failed catalogs, empty data and a pending save (${language})`, async () => {
    const i18n = createInstance()
    await i18n.init({ lng: language, resources: { [language]: { translation: require(`../src/shared/i18n/locales/${language}/translation.json`) } } })
    for (const state of ["loaded", "loading", "list-error", "templates-error", "presentations-error", "saving", "empty"]) {
        const client = new QueryClient({ defaultOptions: { queries: { retry: false, retryOnMount: false, staleTime: Infinity } } })
        const componentLoad = loader({
            "@/shared/hook/useConfirm": { useConfirm: () => async () => true },
            "react-i18next": { useTranslation: () => ({ t: i18n.t.bind(i18n), i18n }) },
            "@tanstack/react-query": { ...require("@tanstack/react-query"), useMutation: () => ({ isPending: state === "saving", mutate() { throw Error("SSR must not save") } }) },
            "@/shared/auth/usePermission": { usePermission: () => ({ hasPermission: () => true }) },
            "@/feature/rawMaterialTransformation/api/repackingCapacity.api": { getRepackingCapacitiesAPI: async () => [] },
            "@/feature/rawMaterialTransformation/api/transformationConfiguration.api": { getOperationMaintenanceOptionsAPI: async () => options },
            "@/feature/presentation/api/presentation.api": { getPresentationsAPI: async () => ({ data: [] }) },
        })
        if (state !== "loading") {
            client.setQueryData(["repackingCapacities"], state === "empty" ? [] : [repacking])
            client.setQueryData(["operationOptions", "maintenance"], options)
            client.setQueryData(["presentations"], { data: [] })
        }
        const failedKey = { "list-error": ["repackingCapacities"], "templates-error": ["operationOptions", "maintenance"], "presentations-error": ["presentations"] }[state]
        if (failedKey) client.getQueryCache().find({ queryKey: failedKey }).setState({ data: undefined, status: "error", error: Error("Synthetic failure"), fetchStatus: "idle" })
        const { RepackingCapacitySection } = componentLoad("src/feature/rawMaterialTransformation/component/repackingCapacitySection.component.tsx")
        const markup = renderToStaticMarkup(React.createElement(QueryClientProvider, { client }, React.createElement(RepackingCapacitySection)))
        if (state.endsWith("error")) assert.ok(markup.includes(i18n.t("common.loadError")), state)
        if (state === "loading") assert.ok(markup.includes(i18n.t("common.loading")))
        assert.equal(markup.includes(i18n.t("lineCapacity.repacking.empty")), state === "empty", state)
        const disabled = ["loading", "templates-error", "presentations-error", "saving"].includes(state)
        const presentationSelect = markup.match(/<select[^>]*id="repackingPresentation"[^>]*>/)[0]
        const submitButton = markup.match(/<button[^>]*type="submit"[^>]*>/)[0]
        assert.equal(/\sdisabled=/.test(presentationSelect), disabled, state)
        assert.equal(/\sdisabled=/.test(submitButton), disabled, state)
        if (state === "saving") assert.ok(markup.match(/<button[^>]*>/g).every(button => /\sdisabled=/.test(button)))
        client.clear()
    }
})
const snapshot = { formulaVersion: 1, configuration: { id: 1, revision: 1, displayName: configuration.displayName, sourceCode: configuration.sourceCode, targetCode: configuration.targetCode, targetState: configuration.targetState },
    rate: { ...options.rate, gtqPerUsd: "8" }, stages: configuration.stages.map((stage, index) => ({ ...stage, templateRevision: 3, templateCode: "RMP", templateName: "Reception", lineName: "Line 1", shift: "AM", hourlyCostGtq: "1454",
        baseCapacityLbPerHour: stage.capacityLbPerHour, baseConversionPercentage: stage.conversionPercentage, equivalentLbPerHour: index === 0 ? 9000 : 800, costGtqPerPound: index === 0 ? 0.161555555556 : 1.8175, costUsdPerProcessedPound: index === 0 ? 0.020194444444 : 0.2271875 })) }

test("a product has one route: the saved cost's route while it is still active, otherwise the newest", () => {
    const newer = { ...configuration, id: 2, displayName: "Newer line" }
    assert.equal(util.productRoute([newer, configuration], 1).id, 1)
    assert.equal(util.productRoute([newer, configuration], 99).id, 2)
    assert.equal(util.productRoute([newer, configuration]).id, 2)
    assert.equal(util.productRoute([], 1), null)
    assert.deepEqual(util.routeReference(configuration), { id: 1, revision: 1, displayName: configuration.displayName, targetName: configuration.targetName, sourceCode: configuration.sourceCode })
})
test("routes live inside Raw material processing: no separate menu entry, old URLs redirect and the exchange rate has its own page", () => {
    const navigation = load("src/shared/layout/adminNavigation.ts")
    const production = navigation.NAV_GROUPS.find(group => group.id === "production")
    // Producción agrupa todo lo de transformación y los costos adicionales (hoja técnica); Catálogo ya no los repite.
    assert.deepEqual(production.items.map(item => item.url), ["/admin/line-capacities", "/admin/raw-material-sources", "/admin/raw-material-transformations", "/admin/labor-templates", "/admin/processing-costs", "/admin/production-import"])
    assert.equal(navigation.NAV_GROUPS.some(group => group.items.some(item => item.url.startsWith("/admin/production-parameters"))), false)
    // Carga de Producción (tres pasos, un Excel por paso): al final del grupo, solo para quien puede crear parámetros.
    assert.equal(production.items.at(-1).permission, "transformationSettings:create")
    assert.equal(production.items[0].permission, "transformationSettings:view")
    const catalogUrls = navigation.NAV_GROUPS.find(group => group.id === "catalog").items.map(item => item.url)
    assert.equal(catalogUrls.some(url => ["/admin/raw-material-transformations", "/admin/labor-templates", "/admin/raw-material-sources", "/admin/processing-costs"].includes(url)), false)
    assert.equal(navigation.getLayoutTitleKey("/admin/exchange-rate"), "transformationOperation.rateTitle")
    assert.equal(navigation.getLayoutTitleKey("/admin/raw-material-transformations/create"), "rawMaterialTransformation.navTitle")
    // Enlaces guardados de Rutas de producción llevan a Transformación de MP; el tipo de cambio tiene su propia URL.
    const routes = fs.readFileSync("src/shared/router/AdminRoutes.tsx", "utf8")
    for (const [from, to] of [["production-parameters", "/admin/raw-material-transformations"], ["production-parameters/create", "/admin/raw-material-transformations/create"],
        ["production-parameters/:configurationId/edit", "/admin/raw-material-transformations"], ["raw-material-transformations/configurations", "/admin/raw-material-transformations"],
        ["production-parameters/exchange-rate", "/admin/exchange-rate"]]) {
        assert.ok(routes.includes(`{ path: "${from}", component: () => <Navigate to="${to}" replace />`), from)
    }
    assert.ok(routes.includes(`{ path: "exchange-rate", component: TransformationExchangeRatePage, permission: "transformationSettings:view" }`))
    assert.equal(/transformationConfigurations\.page|editTransformationConfiguration\.page/.test(routes), false)
})
test("route API: the product's route is looked up by its output code; preview and save go through with-output", async () => {
    const calls = []
    const calculation = { inputCostUsdPerPound: 0.3, freightUsdPerPound: 0.05, rawMaterialCostUsd: 0.777777777778, directLaborCostUsd: 0.25, packagingCostUsd: 0, otherCostUsd: 0,
        processedCostUsd: 1.027777777778, catalogCostPerPound: 1.0278, lines: [] }
    const detail = { id: 7, unprocessedRawMaterialId: 3, unprocessedCode: "BAN-RAW", unprocessedName: "RAW BANANA", inputCostPerPound: 0.3, processedRawMaterialId: 8, processedCode: "BAN-FROZEN",
        processedName: "FROZEN BANANA", processedIsActive: true, catalogCostPerPound: 1.0278, yieldPercentage: 45, inputCostUsdPerPound: 0.3, processedCostUsd: 1.027777777778, revision: 2,
        createdAt: "2026-12-29T15:00:00.000Z", updatedAt: "2026-12-29T15:00:00.000Z", operationSnapshot: null, processedNameEn: null, ingredientType: "fruit", freightPerPound: 0.05,
        freightUsdPerPound: 0.05, rawMaterialCostUsd: 0.777777777778, directLaborCostUsd: 0.25, packagingCostUsd: 0, otherCostUsd: 0, siblingCount: 0, costs: [] }
    const saved = replacedRoutes => ({ message: "ok", data: { route: configuration, transformation: detail, previousCatalogCostPerPound: 0.9, replacedRoutes, unchanged: false } })
    const api = loader({
        "@/shared/api/api": { __esModule: true, default: {
            get: async (url, request) => { calls.push(["get", url, request]); return { data: { data: options } } },
            post: async (url, body) => { calls.push(["post", url, body])
                return { data: url.endsWith("/preview") ? { data: { calculation, previousCatalogCostPerPound: 0.9, replacedRoutes: 1, existingTransformation: { id: 7, revision: 2 } } } : saved(0) } },
            put: async (url, body) => { calls.push(["put", url, body]); return { data: saved(1) } },
        } },
        "@/shared/api/handleApiError": { handleApiError(error) { throw error } },
    })("src/feature/rawMaterialTransformation/api/transformationConfiguration.api.ts")
    assert.equal((await api.getOperationOptionsAPI({ targetCode: "BAN-FROZEN" })).configurations.length, 1)
    assert.deepEqual(calls[0], ["get", "/transformation-configurations/options", { params: { targetCode: "BAN-FROZEN" } }])
    const { routeId, payload } = transformation.toRouteOutputSaveRequest(formValues())
    assert.equal(routeId, undefined)
    const preview = await api.previewRouteOutputAPI(payload)
    assert.deepEqual(calls[1], ["post", "/transformation-configurations/with-output/preview", payload])
    assert.deepEqual([preview.calculation.catalogCostPerPound, preview.previousCatalogCostPerPound, preview.replacedRoutes, preview.existingTransformation], [1.0278, 0.9, 1, { id: 7, revision: 2 }])
    await api.previewRouteOutputAPI(payload, 1)
    assert.equal(calls[2][1], "/transformation-configurations/1/with-output/preview")
    assert.equal((await api.saveRouteOutputAPI(payload)).data.transformation.id, 7)
    assert.deepEqual(calls[3], ["post", "/transformation-configurations/with-output", payload])
    assert.equal((await api.saveRouteOutputAPI(payload, 1)).data.replacedRoutes, 1)
    assert.deepEqual(calls[4], ["put", "/transformation-configurations/1/with-output", payload])
    // Una ruta ya no se guarda sin su materia prima procesada: no queda API de configuración suelta.
    for (const removed of ["saveOperationConfigurationAPI", "getOperationConfigurationsPaginatedAPI", "getOperationConfigurationAPI"]) assert.equal(removed in api, false)
})
test("saving sends the route (only stage + line) together with the processed raw material; an existing route keeps its names", () => {
    const created = transformation.toRouteOutputSaveRequest(formValues({ costs: [
        { category: "direct_labor", conceptName: "LEGACY", amount: 1, costBasis: "per_processed_pound", poundsPerUnit: null },
        { category: "packaging", conceptName: "BAG", amount: 0.01, costBasis: "per_processed_pound", poundsPerUnit: 5 }] }))
    assert.equal(created.routeId, undefined)
    // Una ruta por producto: la nueva se llama como el producto.
    assert.deepEqual(created.payload.route, { displayName: "FROZEN BANANA", sourceCode: "BAN-RAW", sourceName: "RAW BANANA", targetCode: "BAN-FROZEN", targetName: "FROZEN BANANA",
        targetState: "frozen", isActive: true, expectedVersion: 0, stages: [{ stage: "reception", templateId: 1 }, { stage: "trimming", templateId: 2 }] })
    // La mano de obra la calcula la ruta: el concepto manual de un registro anterior no viaja; las libras por unidad solo con su base.
    assert.deepEqual(created.payload.output.costs, [{ category: "packaging", conceptName: "BAG", amount: 0.01, costBasis: "per_processed_pound", poundsPerUnit: null }])
    assert.equal(created.payload.output.processedNameEn, undefined)
    // Costo y recuperación del origen los pone el servidor desde su catálogo.
    assert.equal(["inputCostPerPound", "yieldPercentage", "inputQuantityPounds"].some(key => key in created.payload.output), false)
    const updated = transformation.toRouteOutputSaveRequest(formValues({ route: util.routeReference({ ...configuration, revision: 4 }), expectedRevision: 3, processedName: "Renamed" }))
    assert.equal(updated.routeId, 1)
    assert.deepEqual([updated.payload.route.displayName, updated.payload.route.targetName, updated.payload.route.expectedVersion], [configuration.displayName, configuration.targetName, 4])
    assert.equal(updated.payload.output.processedName, "Renamed")
    assert.equal(updated.payload.output.expectedTransformationRevision, 3)
})
test("whiteboard preview: C = A × %, cost per pound = B ÷ C and Σ only over complete stages", () => {
    const board = load("src/feature/rawMaterialTransformation/util/operationStagePreview.ts")
    // Pizarrón de piña: RMP A=20,000 · 45 % · B=Q164.54 -> C=9,000; recorte A=2,000 · 100 % · B=Q994.71.
    const reception = board.operationStagePreview(20000, 45, 164.54, 7.65)
    assert.equal(reception.equivalentLbPerHour, 9000)
    assert.ok(Math.abs(reception.costGtqPerPound - 164.54 / 9000) < 1e-12)
    assert.ok(Math.abs(reception.costUsdPerPound - 164.54 / 9000 / 7.65) < 1e-12)
    const trimming = board.operationStagePreview(2000, 100, 994.71, 7.65)
    assert.equal(trimming.equivalentLbPerHour, 2000)
    assert.equal(board.operationStagePreview(Number.NaN, 45, 164.54, 7.65), null)
    assert.equal(board.operationStagePreview(20000, 0, 164.54, 7.65), null)
    assert.equal(board.operationStagePreview(20000, 101, 164.54, 7.65), null)
    assert.equal(board.operationStagePreview(20000, 45, undefined, 7.65), null)
    assert.equal(board.operationStagePreview(20000, 45, 164.54, undefined).costUsdPerPound, null)
    const total = board.operationBoardTotal([reception, null, trimming])
    assert.equal(total.completeStages, 2)
    assert.ok(Math.abs(total.costGtqPerPound - (164.54 / 9000 + 994.71 / 2000)) < 1e-12)
    assert.equal(board.operationBoardTotal([reception, board.operationStagePreview(2000, 100, 994.71)]).costUsdPerPound, null)
    assert.equal(board.operationBoardTotal([null]), null)
    // Túnel (plantilla Equipo): B = energía 376.96 kW × Q1.39723975 = Q526.70/h, aunque su mano de obra sea 0.
    assert.equal(board.templateHourlyCost({ hourlyCostGtq: 0, totalHourlyCostGtq: 526.7 }), 526.7)
    assert.equal(board.templateHourlyCost({ hourlyCostGtq: 208.77 }), 208.77)
})

test("route stages keep the stage order, two lines of the same stage keep their order and a new stage goes after its own stage", () => {
    const stored = { stages: [{ stage: "freezing", templateId: 9 }, { stage: "trimming", templateId: 3 }, { stage: "reception", templateId: 1 }, { stage: "trimming", templateId: 4 }] }
    const rows = util.routeStagesOf(stored)
    assert.deepEqual(rows, [{ stage: "reception", templateId: 1 }, { stage: "trimming", templateId: 3 }, { stage: "trimming", templateId: 4 }, { stage: "freezing", templateId: 9 }])
    // Del costo guardado solo se toman etapa y línea.
    assert.deepEqual(util.routeStagesOf(snapshot), [{ stage: "reception", templateId: 1 }, { stage: "washing", templateId: 1 }])
    assert.deepEqual(["reception", "washing", "trimming", "processing", "freezing"].map(stage => util.stageInsertIndex(rows, stage)), [1, 1, 3, 3, 4])
    assert.equal(util.stageInsertIndex([], "processing"), 0)
    assert.equal(util.sameStages(rows, util.routeStagesOf(stored)), true)
    assert.equal(util.sameStages(rows, [...rows].reverse()), false)
    assert.equal(util.sameStages(rows, rows.slice(1)), false)
})
test("the preview is requested only with a complete route and output; the source cost and recovery never travel", () => {
    const request = transformation.toRouteOutputPreviewRequest(formValues())
    assert.ok(request)
    assert.equal(JSON.stringify(request), JSON.stringify(transformation.toRouteOutputSaveRequest(formValues())))
    assert.ok(transformation.toRouteOutputPreviewRequest(formValues({ inputCostPerPound: undefined, yieldPercentage: undefined })))
    for (const incomplete of [{ stages: [] }, { stages: [{ stage: "reception", templateId: Number.NaN }] }, { targetState: "" }, { processedCode: "" }, { processedCode: "ban-raw" },
        { ingredientType: "" }, { stages: [{ stage: "trimming", templateId: 2 }, { stage: "trimming", templateId: 2 }] }]) {
        assert.equal(transformation.toRouteOutputPreviewRequest(formValues(incomplete)), null, JSON.stringify(incomplete))
    }
})

// Sin cantidad a transformar (2026-12-28): el costo por libra no depende de ella; la de cada pedido la calcula la cotización.
test("the transformation form has no quantity: the cost per pound is previewed and saved without it", () => {
    const values = formValues()
    assert.equal(transformation.transformationFormSchema.safeParse(values).success, true)
    assert.equal("inputQuantityPounds" in transformation.transformationFormSchema.shape, false)
    // Un valor viejo nunca viaja: el guardado envía lo que entrega el esquema (zodResolver) y la vista previa tampoco lo lleva.
    assert.equal("inputQuantityPounds" in transformation.transformationFormSchema.parse({ ...values, inputQuantityPounds: 10000 }), false)
    const request = transformation.toRouteOutputPreviewRequest({ ...values, inputQuantityPounds: 10000, quantitySnapshot: { totalCostUsd: 0 } })
    assert.ok(request)
    assert.equal("inputQuantityPounds" in request.payload.output, false)
    assert.equal(JSON.stringify(request), JSON.stringify(transformation.toRouteOutputPreviewRequest(values)))
    // Ni el detalle ni la vista previa leen la estimación de un lote que el servidor aún guarda en registros anteriores.
    assert.equal("quantitySnapshot" in transformation.transformationDetailSchema.shape, false)
    assert.equal("quantitySnapshot" in transformation.transformationPreviewResultSchema.shape, false)
})

test("new transformations start without suggested concepts (energy comes from templates, sanitation is CF-002)", () => {
    const constants = load("src/feature/rawMaterialTransformation/constant/rawMaterialTransformation.constant.ts")
    assert.deepEqual(transformation.ADDITIONAL_COST_CATEGORIES, ["packaging", "other"])
    assert.equal("DEFAULT_COST_CONCEPTS" in constants, false)
    const page = fs.readFileSync(path.join(__dirname, "..", "src/feature/rawMaterialTransformation/page/createRawMaterialTransformation.page.tsx"), "utf8")
    assert.ok(page.includes("costs: [],"))
})

test("a route can repeat a stage with another line (two Trimming lines), never the same line twice in a stage, and has 1 to 10 stages", () => {
    const schema = transformation.transformationFormSchema
    assert.equal(schema.safeParse(formValues({ stages: [{ stage: "reception", templateId: 1 }, { stage: "trimming", templateId: 3 }, { stage: "trimming", templateId: 4 }, { stage: "freezing", templateId: 9 }] })).success, true)
    const duplicate = schema.safeParse(formValues({ stages: [{ stage: "trimming", templateId: 3 }, { stage: "trimming", templateId: 3 }] }))
    assert.deepEqual(duplicate.error.issues.map(issue => [issue.path.join("."), issue.message]), [["stages", transformation.CUSTOM_RULE_MESSAGES.duplicateLine]])
    // La misma línea en etapas distintas sí (p. ej. recepción y lavado con la misma cuadrilla).
    assert.equal(schema.safeParse(formValues({ stages: [{ stage: "reception", templateId: 1 }, { stage: "washing", templateId: 1 }] })).success, true)
    assert.deepEqual(schema.safeParse(formValues({ stages: [] })).error.issues.map(issue => issue.message), [transformation.CUSTOM_RULE_MESSAGES.stagesRequired])
    const eleven = Array.from({ length: 11 }, (_, index) => ({ stage: "trimming", templateId: index + 1 }))
    assert.equal(schemas.MAX_ROUTE_STAGES, 10)
    assert.equal(schema.safeParse(formValues({ stages: eleven })).success, false)
    assert.equal(schema.safeParse(formValues({ stages: eleven.slice(0, 10) })).success, true)
    assert.equal(schema.safeParse(formValues({ processedCode: "ban-raw" })).error.issues[0].message, transformation.CUSTOM_RULE_MESSAGES.codesMustDiffer)
})
test("a configuration stage only references its template: lb/h and measurement state come from the line capacity catalog", () => {
    const stages = configuration.stages.map(({ stage, templateId, conversionPercentage }) => ({ stage, templateId, conversionPercentage }))
    const values = { ...configuration, stages, expectedVersion: 0 }
    assert.equal(schemas.operationConfigurationSchema.safeParse(values).success, true)
    assert.equal(schemas.operationConfigurationSchema.safeParse({ ...values, stages: [{ ...stages[1], conversionPercentage: undefined }] }).success, true)
    assert.equal(schemas.operationConfigurationSchema.safeParse({ ...values, stages: [{ ...stages[1], conversionPercentage: 0 }] }).success, false)
    assert.equal(schemas.operationConfigurationSchema.safeParse({ ...values, stages: [{ ...stages[0], templateId: undefined }] }).success, false)
    // El formulario no envía lb/h ni estado: zod los descarta.
    assert.deepEqual(schemas.operationConfigurationSchema.parse({ ...values, stages: [configuration.stages[0]] }).stages[0], stages[0])
    assert.equal(schemas.conversionIsDerived("raw_material", "frozen"), true)
    assert.equal(schemas.conversionIsDerived("frozen", "frozen"), true)
    assert.equal(schemas.conversionIsDerived("washed", "frozen"), false)
    assert.equal(schemas.operationConfigurationSchema.safeParse({ ...values, stages: [stages[0], stages[0]] }).success, false)
    // Dos líneas de la misma etapa (p. ej. dos Recortes) sí.
    assert.equal(schemas.operationConfigurationSchema.safeParse({ ...values, stages: [stages[0], { ...stages[0], templateId: 2 }] }).success, true)
    assert.equal(schemas.operationRateSchema.safeParse({ gtqPerUsd: 8, rateDate: "2026-02-30", source: "Test", expectedVersion: 0 }).success, false)
    // Rendimiento = línea + SKU (en mayúsculas) + lb/h; sin origen, etapa ni estado de medida.
    const capacityValues = { templateId: 1, skuCode: " ptc-mango-6x48 ", capacityLbPerHour: 350, isPrimary: false, isActive: true }
    assert.equal(schemas.lineCapacityFormSchema.safeParse({ ...capacityValues, capacityLbPerHour: 0 }).success, false)
    assert.equal(schemas.lineCapacityFormSchema.safeParse({ ...capacityValues, skuCode: "  " }).success, false)
    assert.equal(schemas.lineCapacityFormSchema.safeParse({ ...capacityValues, skuCode: "X".repeat(61) }).success, false)
    assert.deepEqual(schemas.lineCapacityFormSchema.parse({ ...capacityValues, stage: "trimming", inputState: "washed" }), { ...capacityValues, skuCode: "PTC-MANGO-6X48" })
    assert.equal(schemas.lineCapacitySchema.safeParse(capacities[0]).success, true)
})

test("line capacity API: paginated search with SKU filter, full list per SKU, identity-free edits and the plant file load", async () => {
    const calls = []
    const api = loader({
        "@/shared/api/api": { __esModule: true, default: {
            get: async (url, request) => { calls.push(["get", url, request]); return { data: url.endsWith("/11") ? { data: capacities[0] } : request.params.page ? { data: capacities, meta: { page: 1, limit: 10, total: 2, totalPages: 1 } } : { data: capacities } } },
            post: async (url, body) => { calls.push(["post", url, body]); return { data: { message: "ok", data: { ...capacities[0], recalculatedTransformations: 0 } } } },
            put: async (url, body) => { calls.push(["put", url, body]); return { data: { message: "ok", data: { ...capacities[0], recalculatedTransformations: 2 } } } },
        } },
        "@/shared/api/handleApiError": { handleApiError(error) { throw error } },
    })("src/feature/rawMaterialTransformation/api/lineCapacity.api.ts")
    assert.equal((await api.getLineCapacitiesAPI({ page: 1, search: "  piña ", skuCode: "PTC1" })).meta.total, 2)
    assert.deepEqual(calls[0], ["get", "/line-capacities", { params: { page: 1, search: "piña", skuCode: "PTC1" } }])
    assert.equal((await api.getLineCapacitiesForSkuAPI("BAN-FROZEN")).length, 2)
    assert.deepEqual(calls[1][2], { params: { skuCode: "BAN-FROZEN" } })
    assert.equal((await api.getLineCapacityAPI(11)).capacityLbPerHour, 800)
    await api.createLineCapacityAPI({ templateId: 1, skuCode: "BAN-FROZEN", capacityLbPerHour: 800, isPrimary: false, isActive: true })
    assert.deepEqual(calls[3], ["post", "/line-capacities", { templateId: 1, skuCode: "BAN-FROZEN", capacityLbPerHour: 800, isPrimary: false, isActive: true }])
    assert.equal((await api.updateLineCapacityAPI(11, { capacityLbPerHour: 900, isPrimary: true, isActive: true, expectedVersion: 1 })).data.recalculatedTransformations, 2)
    assert.deepEqual(calls[4], ["put", "/line-capacities/11", { capacityLbPerHour: 900, isPrimary: true, isActive: true, expectedVersion: 1 }])
})

for (const language of ["es", "en"]) {
    test(`renders the route inside the transformation, the exchange rate page and the frozen calculation in ${language}`, async () => {
        const i18n = createInstance()
        await i18n.init({ lng: language, resources: { [language]: { translation: require(`../src/shared/i18n/locales/${language}/translation.json`) } }, interpolation: { escapeValue: false } })
        let allowed = () => true
        const componentLoad = loader({
            "@/shared/hook/useConfirm": { useConfirm: () => async () => true },
            "react-i18next": { useTranslation: () => ({ t: i18n.t.bind(i18n), i18n }) },
            "@/shared/auth/usePermission": { usePermission: () => ({ hasPermission: permission => allowed(permission) }) },
            "@/feature/rawMaterialTransformation/api/rawMaterialTransformation.api": { getTransformationRevisionsAPI: async () => [],
                downloadTransformationsWorkbookAPI: async () => undefined, previewTransformationsBulkAPI: async () => undefined, confirmTransformationsBulkAPI: async () => undefined },
            "@/feature/rawMaterialTransformation/api/unprocessedRawMaterial.api": { getUnprocessedRawMaterialsAPI: async () => ({ data: [source], meta: { page: 1, limit: 20, total: 1, totalPages: 1 } }), getUnprocessedRawMaterialAPI: async () => ({ data: source }),
                downloadUnprocessedRawMaterialsWorkbookAPI: async () => undefined, previewUnprocessedRawMaterialsBulkAPI: async () => undefined, confirmUnprocessedRawMaterialsBulkAPI: async () => undefined },
            "@/shared/api/bulkImport.api": { BulkImportApiError: class BulkImportApiError extends Error { rowErrors = [] } },
            "@/feature/rawMaterialTransformation/api/lineCapacity.api": { getLineCapacitiesForSkuAPI: async () => capacities,
                downloadLineCapacitiesWorkbookAPI: async () => undefined, previewLineCapacitiesBulkAPI: async () => undefined, confirmLineCapacitiesBulkAPI: async () => undefined, getLineCapacitiesAPI: async () => ({ data: capacities, meta: { page: 1, limit: 10, total: 2, totalPages: 1 } }),
                getLineCapacityAPI: async () => capacities[0], createLineCapacityAPI: async () => {}, updateLineCapacityAPI: async () => {} },
            "@/feature/rawMaterialTransformation/api/repackingCapacity.api": { getRepackingCapacitiesAPI: async () => [repacking], createRepackingCapacityAPI: async () => {}, updateRepackingCapacityAPI: async () => {} },
            "@/feature/processingCost/api/processingCost.api": { getProcessingCostsPaginatedAPI: async () => ({ data: [], meta: { page: 1, limit: 100, total: 0, totalPages: 0 } }) },
            "@/feature/presentation/api/presentation.api": { getPresentationsAPI: async () => ({ data: [] }) },
            "@/feature/rawMaterialTransformation/api/transformationConfiguration.api": { getOperationOptionsAPI: async () => options, getOperationMaintenanceOptionsAPI: async () => options, getOperationRateAPI: async () => options.rate,
                saveOperationRateAPI: async () => {}, getTransformationOutputsAPI: async () => [], previewRouteOutputAPI: async () => undefined, saveRouteOutputAPI: async () => undefined },
        })
        const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } })
        client.setQueryData(["operationOptions", "maintenance"], options)
        client.setQueryData(["repackingCapacities"], [repacking])
        client.setQueryData(["presentations"], { data: [] })
        client.setQueryData(["operationRate"], options.rate)
        client.setQueryData(["lineCapacities", "sku", "BAN-FROZEN"], [capacities[0]])
        function render(Component, props, entry = "/admin/raw-material-transformations", routePath = "*") {
            return renderToStaticMarkup(React.createElement(QueryClientProvider, { client }, React.createElement(MemoryRouter, { initialEntries: [entry] },
                React.createElement(Routes, {}, React.createElement(Route, { path: routePath, element: React.createElement(Component, props) })))))
        }
        // React escapa comillas y apóstrofos del texto (p. ej. "product's" en inglés).
        const escapeHtml = text => text.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/'/g, "&#x27;")
        const has = (html, text) => html.includes(escapeHtml(text))
        const locale = language === "en" ? "en-US" : "es-GT"
        const fmt = (value, decimals) => value.toLocaleString(locale, { maximumFractionDigits: decimals })
        const money = value => value.toLocaleString(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
        // Tipo de cambio compartido: página propia, con pestañas a Transformación de MP y Rendimientos (Rutas ya no es pantalla aparte).
        const ratePage = componentLoad("src/feature/rawMaterialTransformation/page/transformationExchangeRate.page.tsx").TransformationExchangeRatePage
        const rateHtml = render(ratePage, {}, "/admin/exchange-rate")
        assert.ok(rateHtml.includes('id="rate-gtqPerUsd"'))
        assert.ok(has(rateHtml, i18n.t("transformationOperation.rateTitle")))
        assert.ok(rateHtml.includes('href="/admin/raw-material-transformations"') && rateHtml.includes('href="/admin/line-capacities"'))
        assert.equal(rateHtml.includes("production-parameters"), false)
        const summary = componentLoad("src/feature/rawMaterialTransformation/component/operationSummary.component.tsx").OperationSummary
        const summaryHtml = render(summary, { snapshot })
        assert.ok(summaryHtml.includes(i18n.t("transformationOperation.conversionYieldLabel", { value: (45).toLocaleString(locale) })))
        assert.ok(summaryHtml.includes("80%"))
        assert.ok(summaryHtml.includes("Synthetic rate"))
        assert.ok(summaryHtml.includes(i18n.t("transformationOperation.states.frozen")))
        assert.equal(summaryHtml.includes("transformationOperation."), false)
        const capacitiesPage = componentLoad("src/feature/rawMaterialTransformation/page/lineCapacities.page.tsx").LineCapacitiesPage
        client.setQueryData(["lineCapacities", "paginated", "", 1, ""], { data: capacities, meta: { page: 1, limit: 10, total: 2, totalPages: 1 } })
        const capacitiesHtml = render(capacitiesPage, {}, "/admin/line-capacities")
        assert.ok(capacitiesHtml.includes(i18n.t("lineCapacity.title")))
        assert.ok(capacitiesHtml.includes('href="/admin/line-capacities/create"'))
        assert.ok(capacitiesHtml.includes('href="/admin/exchange-rate"'))
        // Línea + SKU en la tabla, y la carga del archivo de planta en la misma pantalla.
        assert.ok(capacitiesHtml.includes("1REM2A") && capacitiesHtml.includes("PTC-MANGO-6X48"))
        assert.ok(capacitiesHtml.includes(i18n.t("lineCapacity.sku")))
        assert.ok(capacitiesHtml.includes(i18n.t("lineCapacity.bulk.title")))
        // Sin columna de estado de medida (la pestaña "Raw material processing" no cuenta: se busca la celda exacta).
        assert.equal(capacitiesHtml.includes(`>${i18n.t("transformationOperation.states.raw_material")}<`), false)
        // Reempaque vive en la misma pantalla: fila general marcada como provisional, costo/lb = Q/h ÷ lb/h (÷ tasa).
        assert.ok(capacitiesHtml.includes(i18n.t("lineCapacity.repacking.title")))
        assert.ok(capacitiesHtml.includes(i18n.t("lineCapacity.repacking.general")))
        assert.ok(capacitiesHtml.includes(i18n.t("lineCapacity.repacking.provisional")))
        assert.ok(capacitiesHtml.includes(`USD ${(0.1).toLocaleString(locale)}`))
        // Ruta del producto dentro de Transformación de MP: una ruta por producto, etapas editables con su línea.
        const RouteSection = componentLoad("src/feature/rawMaterialTransformation/component/transformationRouteSection.component.tsx").TransformationRouteSection
        const twoStages = [{ stage: "reception", templateId: 1 }, { stage: "washing", templateId: 1 }]
        function RouteFixture({ processedCode = configuration.targetCode, stages = twoStages, route = configuration, ready = true, savedStages, replacedRoutes = 0 }) {
            const form = useForm({ defaultValues: { unprocessedCode: configuration.sourceCode, processedCode, targetState: "frozen", yieldPercentage: 45, stages, route: route ? util.routeReference(route) : undefined, costs: [] } })
            return React.createElement(RouteSection, { control: form.control, register: form.register, setValue: form.setValue, errors: {}, savedStages,
                productRoute: { options: { data: options, isError: false, isFetching: false, refetch() {} }, route, ready }, preview: { isCalculating: false, error: null, replacedRoutes } })
        }
        const noOutputHtml = render(RouteFixture, { processedCode: "" })
        assert.ok(has(noOutputHtml, i18n.t("transformationOperation.route.chooseOutputFirst")))
        assert.equal(noOutputHtml.includes('id="route-stage-0"'), false)
        // Mientras se busca la ruta del producto no se muestran etapas (se crearía una ruta repetida).
        const searchingHtml = render(RouteFixture, { ready: false })
        assert.ok(has(searchingHtml, i18n.t("transformationOperation.route.searching")))
        assert.equal(searchingHtml.includes('id="route-stage-0"'), false)
        const routeHtml = render(RouteFixture, {})
        assert.ok(routeHtml.includes('id="route-stage-0"') && routeHtml.includes('id="route-stage-1"'))
        assert.equal(routeHtml.includes('id="route-stage-2"'), false)
        assert.ok(routeHtml.includes('id="targetState"'))
        for (const stage of ["reception", "washing", "trimming", "processing", "freezing"]) {
            assert.ok(has(routeHtml, i18n.t("transformationOperation.addStage", { stage: i18n.t(`transformationOperation.stages.${stage}`) })), stage)
        }
        assert.ok(has(routeHtml, i18n.t("transformationOperation.route.repeatHint")))
        assert.equal(has(routeHtml, i18n.t("transformationOperation.route.newRoute")), false)
        assert.equal(has(routeHtml, i18n.t("transformationOperation.route.routeDiffers")), false)
        assert.ok(routeHtml.includes('href="/admin/exchange-rate"'))
        // Costo por etapa en vivo: Q/h ÷ lb/h de la línea con el SKU (RMP con BAN-FROZEN = 800 lb/h, B = Q1,454, tasa 8) y la Σ de referencia.
        assert.ok(has(routeHtml, i18n.t("transformationOperation.route.stageCost", { hourly: money(1454), capacity: fmt(800, 2), gtq: fmt(1454 / 800, 4) })))
        assert.ok(routeHtml.includes(`≈ USD ${fmt(1454 / 800 / 8, 6)}`))
        assert.ok(has(routeHtml, i18n.t("transformationOperation.route.referenceTotal", { gtq: fmt(2 * 1454 / 800, 4) })))
        assert.ok(has(routeHtml, i18n.t("lineCapacity.inline.value", { value: fmt(800, 4), sku: "BAN-FROZEN" })))
        // Producto nuevo sin rendimiento para la línea con su SKU: se captura en la misma etapa y la ruta se crea al guardar.
        client.setQueryData(["lineCapacities", "sku", "BAN-NEW"], [])
        const missingHtml = render(RouteFixture, { processedCode: "ban-new", route: null })
        assert.ok(has(missingHtml, i18n.t("transformationOperation.route.newRoute")))
        assert.ok(has(missingHtml, i18n.t("lineCapacity.missingShort")))
        assert.ok(has(missingHtml, i18n.t("lineCapacity.inline.save")))
        assert.ok(/<input[^>]*type="number"[^>]*name="capacityLbPerHour"/.test(missingHtml))
        assert.ok(has(missingHtml, i18n.t("transformationOperation.route.stageCostPending")))
        assert.equal(missingHtml.includes('href="/admin/line-capacities/create?'), false)
        // La ruta del producto sale de otro origen: avisa el cambio; otras rutas activas del producto se desactivan al guardar.
        const otherSourceHtml = render(RouteFixture, { route: { ...configuration, sourceCode: "OLD-RAW" }, replacedRoutes: 2 })
        assert.ok(has(otherSourceHtml, i18n.t("transformationOperation.route.otherSource", { from: "OLD-RAW", to: configuration.sourceCode })))
        assert.ok(has(otherSourceHtml, i18n.t("transformationOperation.route.replacedRoutes", { count: 2 })))
        // Al editar: si la ruta guardada tiene otras etapas que el costo, se ofrece usar las de la ruta.
        const differsHtml = render(RouteFixture, { stages: [twoStages[0]], savedStages: [twoStages[0]] })
        assert.ok(has(differsHtml, i18n.t("transformationOperation.route.routeDiffers")))
        assert.ok(has(differsHtml, i18n.t("transformationOperation.route.useRouteStages")))
        // Hasta 10 etapas: al llegar al máximo los botones de etapa se deshabilitan.
        const fullHtml = render(RouteFixture, { stages: Array.from({ length: 10 }, (_, index) => ({ stage: "trimming", templateId: index + 1 })) })
        assert.ok(fullHtml.includes('id="route-stage-9"'))
        assert.ok(has(fullHtml, i18n.t("transformationOperation.route.maxStages", { count: 10 })))
        assert.ok((fullHtml.match(/<button[^>]*disabled=""/g) ?? []).length >= 5)
        const GeneralSection = componentLoad("src/feature/rawMaterialTransformation/component/transformationGeneralSection.component.tsx").TransformationGeneralSection
        function GeneralFormFixture() {
            const form = useForm({ defaultValues: { unprocessedCode: "RAW", processedCode: "OUT", costs: [] } })
            return React.createElement(GeneralSection, { control: form.control, register: form.register, setValue: form.setValue, errors: {} })
        }
        // Sin cantidad a transformar (2026-12-28): la sección general ya no pide libras.
        const generalFormHtml = render(GeneralFormFixture, {})
        assert.ok(generalFormHtml.includes('id="yieldPercentage"'))
        assert.equal(generalFormHtml.includes("inputQuantityPounds"), false)
        assert.equal(generalFormHtml.includes("rawMaterialTransformation."), false)
        // Origen elegido del catálogo: costo solo lectura con fecha y uso, sin campo editable.
        client.setQueryData(["unprocessedRawMaterials", "detail", 3], { data: source })
        client.setQueryData(["unprocessedRawMaterials", "search", ""], { data: [source], meta: { page: 1, limit: 20, total: 1, totalPages: 1 } })
        function SourceFixture() {
            const form = useForm({ defaultValues: { unprocessedCode: source.code, processedCode: "OUT", costs: [] } })
            return React.createElement(GeneralSection, { control: form.control, register: form.register, setValue: form.setValue, errors: {}, currentSourceId: 3 })
        }
        const sourceHtml = render(SourceFixture, {})
        const { formatSourceCost } = componentLoad("src/feature/rawMaterialTransformation/util/formatSourceCost.ts")
        assert.ok(sourceHtml.includes(formatSourceCost(0.3, language)))
        assert.ok(sourceHtml.includes('aria-readonly="true"'))
        assert.equal(sourceHtml.includes('id="inputCostPerPound"'), false)
        assert.equal(sourceHtml.includes('name="inputCostPerPound"'), false)
        assert.equal(sourceHtml.includes('id="unprocessedName"'), false)
        assert.ok(sourceHtml.includes('href="/admin/raw-material-sources/3/edit"'))
        assert.ok(sourceHtml.includes(i18n.t("rawMaterialTransformation.form.sourceUsage", { count: 2 })))
        assert.ok(sourceHtml.includes(i18n.t("rawMaterialTransformation.form.sourceSharedNotice", { count: 1 })))
        assert.ok(sourceHtml.includes(`${source.code} · ${source.displayName}`))
        // Recuperación: única por origen, se muestra con candado y el campo de la transformación es solo lectura.
        const percent = value => `${value.toLocaleString(language === "en" || String(language).startsWith("en") ? "en-US" : "es-GT", { maximumFractionDigits: 4 })} %`
        assert.ok(sourceHtml.includes(i18n.t("rawMaterialTransformation.form.sourceYield")))
        assert.ok(sourceHtml.includes(percent(45)))
        assert.match(sourceHtml, /<input[^>]*id="yieldPercentage"[^>]*readonly=""/i)
        assert.ok(sourceHtml.includes(i18n.t("rawMaterialTransformation.form.yieldReadOnly")))
        // Producto de salida: solo las salidas del origen elegido (el backend filtra las configuraciones activas).
        assert.ok(sourceHtml.includes(i18n.t("rawMaterialTransformation.form.outputProduct")))
        client.setQueryData(["transformationOutputs", "ban-raw"], [
            { targetCode: "PCS-SQ", targetName: "Square cut", targetStates: ["trimmed"], configurations: [{ id: 1, displayName: "Line A", targetState: "trimmed", stageCount: 1 }], catalog: null, transformationId: null },
            { targetCode: "PCS-TRI", targetName: "Triangle cut", targetStates: ["trimmed"], configurations: [{ id: 2, displayName: "Line B", targetState: "trimmed", stageCount: 1 }],
                catalog: { rawMaterialId: 8, code: "PCS-TRI", displayName: "TRIANGLE", displayNameEn: "TRIANGLE EN", ingredientType: "fruit", isActive: true }, transformationId: 7 },
        ])
        const outputsHtml = render(SourceFixture, {})
        assert.ok(outputsHtml.includes(`PCS-SQ · Square cut (${i18n.t("transformationOperation.states.trimmed")})`))
        assert.ok(outputsHtml.includes(`PCS-TRI · Triangle cut (${i18n.t("transformationOperation.states.trimmed")}) — ${i18n.t("rawMaterialTransformation.form.outputHasTransformation")}`))
        assert.ok(outputsHtml.includes(i18n.t("rawMaterialTransformation.form.outputNew")))
        assert.equal(outputsHtml.includes("OTHER-OUT"), false)
        function NoSourceFixture() {
            const form = useForm({ defaultValues: { unprocessedCode: "", processedCode: "", costs: [] } })
            return React.createElement(GeneralSection, { control: form.control, register: form.register, setValue: form.setValue, errors: {} })
        }
        const noSourceHtml = render(NoSourceFixture, {})
        assert.ok(noSourceHtml.includes(i18n.t("rawMaterialTransformation.form.outputChooseSourceFirst")))
        assert.equal(noSourceHtml.includes('id="outputProduct"'), false)
        // Al editar: el código de salida queda fijo (la ruta y el costo se guardan sobre esa materia prima procesada); nombre editable.
        function EditGeneralFixture() {
            const form = useForm({ defaultValues: { unprocessedCode: source.code, processedCode: "BAN-FROZEN", processedName: "FROZEN BANANA", costs: [] } })
            return React.createElement(GeneralSection, { control: form.control, register: form.register, setValue: form.setValue, errors: {}, currentSourceId: 3, currentTransformationId: 7 })
        }
        const editGeneralHtml = render(EditGeneralFixture, {})
        assert.equal(editGeneralHtml.includes('id="outputProduct"'), false)
        assert.match(editGeneralHtml, /<input[^>]*id="processedCode"[^>]*readonly=""/i)
        assert.ok(has(editGeneralHtml, i18n.t("rawMaterialTransformation.form.codeLocked")))
        assert.doesNotMatch(editGeneralHtml, /<input[^>]*id="processedName"[^>]*readonly=""/i)
        // Catálogo de orígenes: listado y edición con código fijo.
        client.setQueryData(["unprocessedRawMaterials", "paginated", 1, ""], { data: [source], meta: { page: 1, limit: 10, total: 1, totalPages: 1 } })
        const sourcesPage = componentLoad("src/feature/rawMaterialTransformation/page/unprocessedRawMaterials.page.tsx").UnprocessedRawMaterialsPage
        const sourcesHtml = render(sourcesPage, {}, "/admin/raw-material-sources")
        assert.ok(sourcesHtml.includes(source.code))
        assert.ok(sourcesHtml.includes(formatSourceCost(0.3, language)))
        assert.ok(sourcesHtml.includes('href="/admin/raw-material-sources/3/edit"'))
        // Carga masiva (crear y actualizar por Excel) en la misma pantalla, para quien puede crear y editar.
        assert.ok(sourcesHtml.includes(i18n.t("unprocessedRawMaterial.bulk.title")))
        assert.ok(sourcesHtml.includes(i18n.t("unprocessedRawMaterial.yield")))
        assert.ok(sourcesHtml.includes(percent(45)))
        client.setQueryData(["unprocessedRawMaterials", "paginated", 1, ""], { data: [{ ...source, yieldPercentage: null }], meta: { page: 1, limit: 10, total: 1, totalPages: 1 } })
        assert.ok(render(sourcesPage, {}, "/admin/raw-material-sources").includes(i18n.t("unprocessedRawMaterial.yieldNotSet")))
        // Carga de Producción: tres pasos numerados (orígenes → rendimientos → transformaciones), cada uno con su Excel.
        const productionPage = componentLoad("src/feature/rawMaterialTransformation/page/productionImport.page.tsx").ProductionImportPage
        const productionHtml = render(productionPage, {}, "/admin/production-import")
        const stepTitles = ["sources", "capacities", "transformations"].map(key => i18n.t(`productionImport.steps.${key}.title`))
        // Los títulos se buscan desde la primera tarjeta: los enlaces de arriba repiten «Rendimientos por línea».
        const stepsHtml = productionHtml.slice(productionHtml.indexOf("aria-expanded"))
        const positions = stepTitles.map(title => stepsHtml.indexOf(escapeHtml(title)))
        assert.ok(positions.every(position => position >= 0))
        assert.deepEqual(positions, positions.toSorted((a, b) => a - b))
        for (const url of ["/admin/labor-templates", "/admin/exchange-rate", "/admin/raw-material-sources", "/admin/line-capacities", "/admin/raw-material-transformations"]) assert.ok(productionHtml.includes(`href="${url}"`), url)
        assert.equal(has(productionHtml, i18n.t("productionImport.noPermission")), false)
        assert.equal(/productionImport\.|rawMaterialTransformation\.bulk\./.test(productionHtml), false)
        // Quien solo administra parámetros de producción carga rendimientos; orígenes y transformaciones piden crear y editar
        // transformaciones, y el paso lo dice en lugar del panel.
        allowed = permission => permission.startsWith("transformationSettings:")
        const limitedHtml = render(productionPage, {}, "/admin/production-import")
        allowed = () => true
        assert.equal(limitedHtml.split(escapeHtml(i18n.t("productionImport.noPermission"))).length - 1, 2)
        assert.ok(has(limitedHtml, i18n.t("productionImport.steps.capacities.help")))
        // Panel de Transformaciones abierto: instrucciones, descargar, elegir archivo y revisar; la vista previa llega al revisar.
        globalThis.localStorage = { getItem: () => "1", setItem() {} }
        const transformationImportHtml = render(componentLoad("src/feature/rawMaterialTransformation/component/transformationImportPanel.component.tsx").TransformationImportPanel, {})
        delete globalThis.localStorage
        for (const key of ["title", "subtitle", "description", "download", "validate"]) assert.ok(has(transformationImportHtml, i18n.t(`rawMaterialTransformation.bulk.${key}`)), key)
        assert.equal(transformationImportHtml.includes('role="alert"'), false)
        const sourceForm = componentLoad("src/feature/rawMaterialTransformation/page/editUnprocessedRawMaterial.page.tsx").UnprocessedRawMaterialForm
        const sourceFormHtml = render(sourceForm, { source, isSaving: false, onSubmit() {} })
        assert.match(sourceFormHtml, /<input[^>]*id="code"[^>]*readonly=""/i)
        assert.ok(sourceFormHtml.includes('id="costPerPound"'))
        assert.match(sourceFormHtml, /<input[^>]*id="yieldPercentage"/i)
        assert.doesNotMatch(sourceFormHtml, /<input[^>]*id="yieldPercentage"[^>]*readonly=""/i)
        assert.ok(sourceFormHtml.includes(i18n.t("unprocessedRawMaterial.yieldHint")))
        assert.ok(render(sourceForm, { source: { ...source, yieldPercentage: null }, isSaving: false, onSubmit() {} }).includes(i18n.t("unprocessedRawMaterial.yieldMissing")))
        assert.ok(sourceFormHtml.includes(i18n.t("unprocessedRawMaterial.codeFixed")))
        assert.doesNotMatch(render(sourceForm, { isSaving: false, onSubmit() {} }), /readonly=""/i)
        assert.equal(sourceFormHtml.includes("unprocessedRawMaterial."), false)
        const Form = componentLoad("src/feature/rawMaterialTransformation/component/transformationForm.component.tsx").TransformationForm
        const transformationValues = { unprocessedCode: configuration.sourceCode, unprocessedName: configuration.sourceName, processedCode: configuration.targetCode, processedName: configuration.targetName,
            ingredientType: "fruit", targetState: "frozen", stages: [], inputCostPerPound: 1.5, freightPerPound: 0, yieldPercentage: 45,
            costs: [{ category: "packaging", conceptName: "BAG-TEST", amount: 0, costBasis: "per_processed_pound" }, { category: "other", conceptName: "ELECTRICITY-TEST", amount: 0, costBasis: "per_processed_pound" }] }
        const formProps = { submitLabel: "SAVE-TEST", isSubmitting: false, onSubmit() {}, cancelTo: "/admin/raw-material-transformations" }
        const formHtml = render(Form, { ...formProps, defaultValues: transformationValues })
        assert.ok(has(formHtml, i18n.t("transformationOperation.route.title")))
        assert.ok(has(formHtml, i18n.t("transformationOperation.route.searching")))
        assert.match(formHtml, /type="submit"[^>]*disabled=""/)
        assert.equal(formHtml.includes(`>${i18n.t("rawMaterialTransformation.category.direct_labor")}</h2>`), false)
        assert.ok(formHtml.includes('name="costs.1.conceptName"'))
        assert.ok(formHtml.includes(`>${i18n.t("rawMaterialTransformation.category.other")}</h2>`))
        assert.equal(formHtml.includes("production-parameters"), false)
        assert.equal(has(formHtml, i18n.t("transformationOperation.legacyLaborNotice")), false)
        // Registro anterior con mano de obra capturada a mano: se avisa que al guardar la reemplaza la de la ruta.
        const legacyLaborHtml = render(Form, { ...formProps, hadManualLabor: true, defaultValues: transformationValues })
        assert.ok(has(legacyLaborHtml, i18n.t("transformationOperation.legacyLaborNotice")))
        assert.match(legacyLaborHtml, /type="submit"[^>]*disabled=""/)
        if (process.env.LEGUMEX_OPERATION_REVIEW) {
            const directory = path.resolve(process.env.LEGUMEX_OPERATION_REVIEW)
            fs.mkdirSync(directory, { recursive: true })
            const assets = path.resolve("dist/assets")
            const css = require("node:url").pathToFileURL(path.join(assets, fs.readdirSync(assets).find(name => /^index-.*\.css$/.test(name)))).href
            for (const [name, html] of [["rate", rateHtml], ["summary", summaryHtml], ["route", routeHtml], ["route-missing", missingHtml], ["route-full", fullHtml], ["general-form", generalFormHtml], ["form", formHtml], ["labor-legacy", legacyLaborHtml]]) {
                fs.writeFileSync(path.join(directory, `${language}-${name}.html`), `<!doctype html><html lang="${language}"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="${css}"><body class="bg-canvas text-ink-900"><main class="mx-auto max-w-6xl p-4"><h1 class="mb-4 text-xl font-semibold">${i18n.t("transformationOperation.title")}</h1>${html}</main></body></html>`)
            }
        }
        client.clear()
    })
}

test("transformation bulk API: download the workbook, preview the file and confirm the same file with its hash", async () => {
    const calls = []
    const item = { row: 2, outputCode: "PINA-REC", outputName: "Piña recortada", sourceCode: "PINA-MD2",
        stages: [{ stage: "reception", templateCode: "T-REC" }, { stage: "trimming", templateCode: "T-RECORTE" }, { stage: "trimming", templateCode: "T-RECORTE2" }],
        before: null, after: 0.512345678901, percent: null, warning: false, newRoute: true, routeChanged: true, previousSourceCode: null, linked: false, replacedRoutes: 0, legacyLabor: false, renamed: false }
    const summary = { rows: 2, created: 1, updated: 0, unchanged: 1, skipped: 0, newRoutes: 1, linked: 0, replacedRoutes: 0, warnings: 0 }
    let preview = { previewHash: "a".repeat(64), summary, created: [item], updated: [], skipped: [], issues: [] }
    const api = loader({
        "@/shared/api/api": { __esModule: true, default: {
            get: async (url, request) => { calls.push(["get", url, request]); return { data: "xlsx" } },
            post: async (url, form) => { calls.push(["post", url, form.get("file").name, form.get("previewHash")])
                return { data: url.endsWith("/preview") ? { data: preview } : { message: "ok", data: { created: 1, updated: 0, unchanged: 1, skipped: 0 } } } },
        } },
        "@/shared/api/handleApiError": { handleApiError(error) { throw error }, apiErrorMessage: () => "error" },
    })("src/feature/rawMaterialTransformation/api/rawMaterialTransformation.api.ts")
    const file = new File(["xlsx"], "transformaciones.xlsx")
    assert.equal(await api.downloadTransformationsWorkbookAPI(), "xlsx")
    assert.deepEqual(calls[0], ["get", "/raw-material-transformations/bulk/export", { responseType: "blob" }])
    const parsed = await api.previewTransformationsBulkAPI(file)
    assert.deepEqual(calls[1], ["post", "/raw-material-transformations/bulk/preview", "transformaciones.xlsx", null])
    // Dos líneas de Recorte llegan en su orden.
    assert.deepEqual(parsed.created[0].stages.map(row => `${row.stage}:${row.templateCode}`), ["reception:T-REC", "trimming:T-RECORTE", "trimming:T-RECORTE2"])
    const saved = await api.confirmTransformationsBulkAPI(file, "a".repeat(64))
    assert.deepEqual(calls[2], ["post", "/raw-material-transformations/bulk/confirm", "transformaciones.xlsx", "a".repeat(64)])
    assert.deepEqual(saved.data, { created: 1, updated: 0, unchanged: 1, skipped: 0 })
    // Con errores no hay hash (no se puede confirmar) y una etapa desconocida no pasa el esquema.
    preview = { ...preview, previewHash: null, issues: [{ row: 3, field: "Recorte", message: "No existe" }] }
    assert.equal((await api.previewTransformationsBulkAPI(file)).previewHash, null)
    preview = { ...preview, created: [{ ...item, stages: [{ stage: "cooking", templateCode: "T-REC" }] }] }
    await assert.rejects(api.previewTransformationsBulkAPI(file))
})

test("source search sends the code-or-name term with pagination and never a cost", async () => {
    const calls = []
    const apiLoad = loader({
        "@/shared/api/api": { __esModule: true, default: { get: async (url, config) => { calls.push([url, config]); return { data: { data: [source], meta: { page: 1, limit: 20, total: 1, totalPages: 1 } } } },
            put: async (url, body) => { calls.push([url, body]); return { data: { message: "ok", data: { ...source, recalculatedTransformations: 2 } } } } } },
        "@/shared/api/handleApiError": { handleApiError: error => { throw error } },
    })
    const sourceApi = apiLoad("src/feature/rawMaterialTransformation/api/unprocessedRawMaterial.api.ts")
    assert.deepEqual((await sourceApi.getUnprocessedRawMaterialsAPI({ page: 1, limit: 20, search: "  piña " })).data, [source])
    assert.deepEqual(calls[0], ["/unprocessed-raw-materials", { params: { page: 1, limit: 20, search: "piña" } }])
    await sourceApi.getUnprocessedRawMaterialsAPI({ page: 2, search: "  " })
    assert.deepEqual(calls[1][1].params, { page: 2, limit: undefined, search: undefined })
    await sourceApi.updateUnprocessedRawMaterialAPI(3, { displayName: "RAW BANANA", costPerPound: 0.36, yieldPercentage: 40, expectedUpdatedAt: source.updatedAt })
    assert.deepEqual(calls[2], ["/unprocessed-raw-materials/3", { displayName: "RAW BANANA", costPerPound: 0.36, yieldPercentage: 40, expectedUpdatedAt: source.updatedAt }])
    const configurationApi = apiLoad("src/feature/rawMaterialTransformation/api/transformationConfiguration.api.ts")
    calls.length = 0
    await configurationApi.getTransformationOutputsAPI("PIN-MD2").catch(() => undefined)
    assert.deepEqual(calls[0], ["/transformation-configurations/outputs", { params: { sourceCode: "PIN-MD2" } }])
    const navigation = load("src/shared/layout/adminNavigation.ts")
    const production = navigation.NAV_GROUPS.find(group => group.id === "production")
    assert.deepEqual(production.items.find(item => item.url === "/admin/raw-material-sources"), { url: "/admin/raw-material-sources", labelKey: "unprocessedRawMaterial.title", icon: production.items.find(item => item.url === "/admin/raw-material-sources").icon, permission: "rawMaterialTransformations:view" })
})

test("edits carry the revision read when the form opened; template forms never send the usage count", () => {
    const parsed = transformation.toRouteOutputSaveRequest(formValues({ expectedRevision: 3 }))
    assert.equal(parsed.payload.output.expectedTransformationRevision, 3)
    const labor = load("src/feature/rawMaterialTransformation/schema/laborTemplate.schema.ts")
    assert.equal("transformationCount" in labor.laborTemplateDetailSchema.shape, true)
    assert.equal("transformationCount" in labor.laborTemplateFormSchema.shape, false)
    for (const language of ["es", "en"]) {
        const translation = require(`../src/shared/i18n/locales/${language}/translation.json`)
        assert.ok(translation.laborTemplate.recalculationNotice_one.includes("{{count}}"))
        assert.ok(translation.laborTemplate.recalculationNotice_other.includes("{{count}}"))
    }
})

test("line positions: consecutive codes keep zero padding and repeated codes are detected inside and across lines", () => {
    const positions = load("src/feature/rawMaterialTransformation/util/laborLinePositions.ts")
    const codes = positions.consecutivePositionCodes("1LNDTA006", 38)
    assert.equal(codes.length, 38)
    assert.deepEqual([codes[0], codes[37]], ["1LNDTA006", "1LNDTA043"])
    assert.deepEqual(positions.consecutivePositionCodes("PUESTO", 3), [])
    assert.deepEqual(positions.consecutivePositionCodes("A1", 0), [])
    const other = { code: "1LMPRA", displayName: "Lavado", plantName: "P1", shift: "AM", isActive: true, positions: [{ code: "1LMPRA001", jobTitle: "LAVADOR" }] }
    const conflicts = positions.positionCodeConflicts([{ code: "1lmpra001" }, { code: "X1" }, { code: "X1" }], [other])
    assert.deepEqual(conflicts.repeated, ["X1"])
    assert.deepEqual(conflicts.inOtherLines, [{ code: "1LMPRA001", line: "1LMPRA" }])
})

test("numbers use one format per language: Guatemala in Spanish, US in English", () => {
    const number = load("src/shared/format/number.ts")
    assert.equal((20000.5).toLocaleString(number.numberLocale("es")), "20,000.5")
    assert.equal((2200).toLocaleString(number.numberLocale("es")), "2,200")
    assert.equal(number.numberLocale("en"), "en-US")
    assert.equal(number.numberLocale(undefined), "es-GT")
})

test("concepts that a manufacturing processing cost already charges are flagged (sanitation = CF-002), others are not", () => {
    const overlap = load("src/feature/rawMaterialTransformation/util/costOverlap.ts")
    const catalog = [
        { code: "CF-002", displayName: "Costo Fabricación Insumos Limpieza Y Sanitización", isActive: true, costType: "manufacturing" },
        { code: "CF-003", displayName: "Costo Fabricación Análisis De Laboratorio", isActive: true, costType: "manufacturing" },
        { code: null, displayName: "Contingencia", isActive: true, costType: "other" },
        { code: "CF-009", displayName: "Etiquetado viejo", isActive: false, costType: "manufacturing" },
    ]
    assert.equal(overlap.overlappingManufacturingCost("SANITIZACIÓN", catalog).code, "CF-002")
    assert.equal(overlap.overlappingManufacturingCost("análisis de laboratorio externo", catalog).code, "CF-003")
    assert.equal(overlap.overlappingManufacturingCost("Etiqueta", catalog), null)
    assert.equal(overlap.overlappingManufacturingCost("Etiquetado", catalog), null)
    assert.equal(overlap.overlappingManufacturingCost("Contingencia", catalog), null)
    assert.equal(overlap.overlappingManufacturingCost("Bolsa", catalog), null)
})

test("man-hours from the cost sheet convert to the exact throughput and the same cost per pound", () => {
    const hours = load("src/feature/rawMaterialTransformation/util/hourEquivalence.ts")
    // Piña: recepción 0.24 HH por 2,200 lb terminadas, medida en materia prima con 45 % de recuperación.
    const reception = hours.capacityFromManHours({ manHours: 0.24, finishedPounds: 2200, inputState: "raw_material", targetState: "frozen", recoveryPercentage: 45 })
    assert.equal(reception.capacityLbPerHour, 20370.3704)
    assert.ok(Math.abs(reception.finishedPoundsPerHour - 9166.666666666666) < 1e-9)
    const tunnel = hours.capacityFromManHours({ manHours: 1, finishedPounds: 2200, inputState: "frozen", targetState: "frozen", recoveryPercentage: 45 })
    assert.deepEqual([tunnel.capacityLbPerHour, tunnel.percentage], [2200, 100])
    const intermediate = hours.capacityFromManHours({ manHours: 0.5, finishedPounds: 1000, inputState: "trimmed", targetState: "frozen", recoveryPercentage: 45, conversionPercentage: 80 })
    assert.equal(intermediate.capacityLbPerHour, 2500)
    assert.equal(hours.capacityFromManHours({ manHours: 0.5, finishedPounds: 1000, inputState: "trimmed", targetState: "frozen", recoveryPercentage: 45 }), null)
    for (const manHours of [0, -1, Number.NaN, undefined]) assert.equal(hours.capacityFromManHours({ manHours, finishedPounds: 2200, inputState: "frozen", targetState: "frozen" }), null)
    // Costo por libra: hoja técnica (Q/h × HH ÷ lb) = sistema (Q/h ÷ (A × %)), salvo el redondeo de 4 decimales de la columna.
    const check = hours.manHourCostCheck(164.538351625269, 0.24, 2200, reception.capacityLbPerHour, reception.percentage)
    assert.ok(Math.abs(check.sheetGtqPerPound - check.systemGtqPerPound) < 1e-9)
    assert.ok(Math.abs(check.sheetGtqPerPound - 0.017949638359120255) < 1e-12)
})

test("unsaved-changes warning only counts fields the user actually changed", () => {
    const { hasDirtyFields } = load("src/shared/form/hasDirtyFields.ts")
    assert.equal(hasDirtyFields({}), false)
    assert.equal(hasDirtyFields({ costs: [{ conceptName: false }], operation: undefined }), false)
    assert.equal(hasDirtyFields({ costs: [undefined, { amount: true }] }), true)
    assert.equal(hasDirtyFields({ processedName: true }), true)
    const form = fs.readFileSync(path.join(__dirname, "../src/feature/rawMaterialTransformation/component/transformationForm.component.tsx"), "utf8")
    assert.ok(form.includes("hasDirtyFields(formState.dirtyFields)"))
    assert.equal(form.includes("useUnsavedChangesWarning(formState.isDirty"), false)
})

test("transformation detail shows its cost history with reason, user and catalog cost before → after", async () => {
    const i18n = createInstance()
    await i18n.init({ lng: "es", resources: { es: { translation: require("../src/shared/i18n/locales/es/translation.json") } }, interpolation: { escapeValue: false } })
    const schema = load("src/feature/rawMaterialTransformation/schema/rawMaterialTransformation.schema.ts")
    const rows = [
        { revision: 2, trigger: "update", reason: "Actualizada desde la ruta Piña chunks", createdByName: "Admin", savedAt: "2026-11-29T18:00:00.000Z", previousCatalogCostPerPound: 0.5416, catalogCostPerPound: 0.5416, processedCostUsd: 0.541562600726 },
        { revision: 1, trigger: "create", reason: "Creación de la transformación", createdByName: null, savedAt: "2026-11-28T18:00:00.000Z", previousCatalogCostPerPound: null, catalogCostPerPound: 0.5416, processedCostUsd: 0.541562600726 },
    ]
    assert.equal(schema.transformationRevisionSchema.array().parse(rows).length, 2)
    assert.equal(schema.transformationRevisionSchema.parse({ ...rows[0], trigger: "future_trigger" }).trigger, "update")
    const componentLoad = loader({
        "react-i18next": { useTranslation: () => ({ t: i18n.t.bind(i18n), i18n }) },
        "@/feature/rawMaterialTransformation/api/rawMaterialTransformation.api": { getTransformationRevisionsAPI: async () => rows },
        "@/feature/rawMaterialTransformation/api/unprocessedRawMaterial.api": { getUnprocessedRawMaterialsAPI: async () => null },
        "@/feature/rawMaterialTransformation/api/transformationConfiguration.api": { getTransformationOutputsAPI: async () => [] },
    })
    const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } })
    client.setQueryData(["rawMaterialTransformations", "revisions", 7], rows)
    const History = componentLoad("src/feature/rawMaterialTransformation/component/transformationHistory.component.tsx").TransformationHistory
    const html = renderToStaticMarkup(React.createElement(QueryClientProvider, { client }, React.createElement(History, { transformationId: 7 })))
    assert.ok(html.includes(i18n.t("rawMaterialTransformation.history.title")))
    assert.ok(html.includes("Actualizada desde la ruta Piña chunks"))
    assert.ok(html.includes(i18n.t("rawMaterialTransformation.history.trigger.create")))
    assert.ok(html.includes("Admin"))
    assert.ok(html.includes("→"))
})

test("packaging screens live in their own Empaques menu group", () => {
    const navigation = load("src/shared/layout/adminNavigation.ts")
    const packagingUrls = ["/admin/packagings", "/admin/packaging-groups", "/admin/generic-packaging", "/admin/pallet-kit"]
    const packaging = navigation.NAV_GROUPS.find(group => group.id === "packaging")
    assert.deepEqual(packaging.items.map(item => item.url), packagingUrls)
    const catalogUrls = navigation.NAV_GROUPS.find(group => group.id === "catalog").items.map(item => item.url)
    assert.equal(catalogUrls.some(url => packagingUrls.includes(url)), false)
    for (const locale of ["es", "en"]) assert.ok(JSON.parse(fs.readFileSync(`src/shared/i18n/locales/${locale}/translation.json`, "utf8")).nav.groups.packaging)
})
