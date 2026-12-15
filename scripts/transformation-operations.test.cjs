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
function operationFromConfiguration(configuration, options) {
    const choices = util.operationLineChoices({ ...options, configurations: [configuration] }, configuration.sourceCode, configuration.targetCode)
    const rows = configuration.stages.map((row, index) => ({ id: `fixture-${index}`, stage: row.stage, key: `${configuration.id}:${row.stage}` }))
    return util.operationFromLines(rows, choices, options)
}
const schemas = load("src/feature/rawMaterialTransformation/schema/transformationOperation.schema.ts")
const transformation = load("src/feature/rawMaterialTransformation/schema/rawMaterialTransformation.schema.ts")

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

test("matches only the selected source and output; multiple compatible alternatives remain explicit", () => {
    assert.equal(util.matchingOperationConfigurations(options, " ban-raw ", "ban-frozen").length, 1)
    assert.equal(util.matchingOperationConfigurations(options, "OTHER", "BAN-FROZEN").length, 0)
    const alternatives = { ...options, configurations: [configuration, { ...configuration, id: 2, displayName: "Other line" }, { ...configuration, id: 3, isActive: false }] }
    assert.deepEqual(util.matchingOperationConfigurations(alternatives, "BAN-RAW", "BAN-FROZEN").map(row => row.id), [1, 2])
})
test("production settings have a direct menu entry outside transformation routes", () => {
    const navigation = load("src/shared/layout/adminNavigation.ts")
    const production = navigation.NAV_GROUPS.find(group => group.id === "production")
    assert.equal(production.items[0].url, "/admin/production-parameters")
    assert.equal(production.items[0].permission, "transformationSettings:view")
    assert.equal(navigation.NAV_GROUPS.find(group => group.id === "catalog").items.some(item => item.url === "/admin/production-parameters"), false)
    // Producción agrupa todo lo de transformación y los costos adicionales (hoja técnica); Catálogo ya no los repite.
    assert.deepEqual(production.items.map(item => item.url), ["/admin/production-parameters", "/admin/line-capacities", "/admin/raw-material-sources", "/admin/raw-material-transformations", "/admin/labor-templates", "/admin/processing-costs", "/admin/production-import"])
    // Carga masiva del libro Producción: al final del grupo, solo para quien puede crear parámetros.
    assert.equal(production.items.at(-1).permission, "transformationSettings:create")
    assert.equal(production.items[1].permission, "transformationSettings:view")
    const catalogUrls = navigation.NAV_GROUPS.find(group => group.id === "catalog").items.map(item => item.url)
    assert.equal(catalogUrls.some(url => ["/admin/raw-material-transformations", "/admin/labor-templates", "/admin/raw-material-sources", "/admin/processing-costs"].includes(url)), false)
    assert.equal(navigation.getLayoutTitleKey("/admin/production-parameters/1/edit"), "transformationOperation.settingsTitle")
    assert.notEqual(navigation.getLayoutTitleKey("/admin/raw-material-transformations/create"), "transformationOperation.settingsTitle")
})
test("returning from a parameter update preserves search and page without allowing an external redirect", () => {
    const target = "/admin/production-parameters?search=banana&page=3"
    assert.equal(util.operationSettingsReturnTo(target), target)
    for (const value of [null, "https://example.com", "//example.com", "/admin/raw-material-transformations/create", "/admin/production-parameters?search=x#other"]) {
        assert.equal(util.operationSettingsReturnTo(value), "/admin/production-parameters")
    }
})
test("API requests use server pagination and exact product filters instead of downloading the full parameter catalog", async () => {
    const calls = []
    const api = loader({
        "@/shared/api/api": { __esModule: true, default: { get: async (url, request) => {
            calls.push({ url, request })
            if (url.endsWith("/options")) return { data: { data: options } }
            if (url.endsWith("/1")) return { data: { data: configuration } }
            return { data: { data: [configuration], meta: { page: 3, limit: 10, total: 31, totalPages: 4 } } }
        } } },
        "@/shared/api/handleApiError": { handleApiError(error) { throw error } },
    })("src/feature/rawMaterialTransformation/api/transformationConfiguration.api.ts")
    assert.equal((await api.getOperationConfigurationsPaginatedAPI({ page: 3, search: "banana" })).meta.totalPages, 4)
    assert.deepEqual(calls[0], { url: "/transformation-configurations", request: { params: { page: 3, search: "banana" } } })
    await api.getOperationOptionsAPI({ sourceCode: "BAN-RAW", targetCode: "BAN-FROZEN" })
    assert.deepEqual(calls[1].request.params, { sourceCode: "BAN-RAW", targetCode: "BAN-FROZEN" })
    assert.equal((await api.getOperationConfigurationAPI(1)).id, 1)
    assert.equal(calls[2].url, "/transformation-configurations/1")
})
test("loads independent stage values without hardcoded conversions and isolates instance edits", () => {
    const operation = operationFromConfiguration(configuration, options)
    assert.deepEqual(operation.stages.map(row => [row.capacityLbPerHour, row.conversionPercentage]), [[20000, 45], [1000, 80]])
    operation.stages[0].capacityLbPerHour = 12000
    operation.stages[0].conversionPercentage = 33
    assert.equal(configuration.stages[0].capacityLbPerHour, 20000)
    assert.equal(configuration.stages[0].conversionPercentage, 45)
    assert.deepEqual(operation.stages[1], { stage: "washing", templateRevision: 3, capacityLbPerHour: 1000, conversionPercentage: 80, configurationId: 1, configurationRevision: 1, templateId: 1 })
    assert.equal("hourlyCostGtq" in operation.stages[0], false)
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

test("a product with a single route proposes all of its stages, including processing and tunnel", () => {
    const route = { ...configuration, stages: [...configuration.stages,
        { stage: "trimming", templateId: 1, inputState: "frozen", capacityLbPerHour: 2200, conversionPercentage: 100 },
        { stage: "processing", templateId: 1, inputState: "frozen", capacityLbPerHour: 2200, conversionPercentage: 100 },
        { stage: "freezing", templateId: 1, inputState: "frozen", capacityLbPerHour: 2200, conversionPercentage: 100 }] }
    const catalog = { ...options, configurations: [route] }
    const choices = util.operationLineChoices(catalog, route.sourceCode, route.targetCode)
    const defaults = util.defaultOperationLines(choices)
    assert.deepEqual(defaults.map(row => row.stage), ["reception", "washing", "trimming", "processing", "freezing"])
    assert.ok(defaults.every(row => row.key.startsWith("1:")))
    assert.equal(new Set(defaults.map(row => row.id)).size, 5)
    assert.equal(util.operationFromLines(defaults, choices, catalog).stages.length, 5)
})

test("missing exchange rate or template never produces a guessed labor calculation", () => {
    assert.equal(operationFromConfiguration(configuration, { ...options, rate: null }), null)
    assert.equal(operationFromConfiguration(configuration, { ...options, templates: [] }), null)
})
test("editing saved data uses the saved mode and keeps live settings out of the payload", () => {
    const operation = util.operationFromSnapshot(snapshot, 17)
    assert.equal(operation.mode, "saved")
    assert.equal(operation.savedTransformationId, 17)
    operation.stages[1].conversionPercentage = 55
    assert.equal(snapshot.stages[1].conversionPercentage, 80)
    const payload = transformation.toPreviewPayload({ unprocessedCode: configuration.sourceCode, processedCode: configuration.targetCode, inputCostPerPound: 1, freightPerPound: 0, yieldPercentage: 50, costs: [], operation })
    assert.equal(payload.operation.rateRevision, 1)
    assert.equal("rate" in payload.operation, false)
    assert.equal("operationSnapshot" in payload, false)
})
test("changing source or output invalidates the previous operation preview until compatible parameters are loaded", () => {
    const values = { unprocessedCode: configuration.sourceCode, processedCode: configuration.targetCode, inputCostPerPound: 1, freightPerPound: 0, yieldPercentage: 50, costs: [], operation: operationFromConfiguration(configuration, options) }
    assert.ok(transformation.toPreviewPayload(values))
    assert.equal(transformation.toPreviewPayload({ ...values, unprocessedCode: "OTHER" }), null)
    assert.equal(transformation.toPreviewPayload({ ...values, processedCode: "OTHER" }), null)
    assert.equal(transformation.toPreviewPayload({ ...values, processedCode: "" }), null)
})

test("quantity is required to save, forwarded as input and never calculated in the browser", () => {
    const values = { unprocessedCode: configuration.sourceCode, unprocessedName: "Raw", processedCode: configuration.targetCode, processedName: "Output", ingredientType: "fruit", inputCostPerPound: 1.5, freightPerPound: 0, yieldPercentage: 45, costs: [], operation: operationFromConfiguration(configuration, options) }
    assert.equal(transformation.transformationFormSchema.safeParse(values).success, false)
    assert.equal(transformation.transformationFormSchema.safeParse({ ...values, inputQuantityPounds: 10000 }).success, true)
    const payload = transformation.toPreviewPayload({ ...values, inputQuantityPounds: 10000, quantitySnapshot: { totalCostUsd: 0 } })
    assert.equal(payload.inputQuantityPounds, 10000)
    assert.equal("quantitySnapshot" in payload, false)
    assert.notEqual(JSON.stringify(payload), JSON.stringify(transformation.toPreviewPayload({ ...values, inputQuantityPounds: 20000 })))
    for (const inputQuantityPounds of [0, -1, NaN, Infinity, 10_000_000_000, "10000"]) {
        assert.equal(transformation.toPreviewPayload({ ...values, inputQuantityPounds }), null)
    }
    assert.ok(transformation.toPreviewPayload(values)) // La consulta por libra con plantillas no exige cantidad.
    assert.equal(transformation.toPreviewPayload({ ...values, operation: null }), null)
    assert.equal(transformation.transformationFormSchema.safeParse({ ...values, inputQuantityPounds: 10000, operation: null }).success, false)
})

test("new transformations start without suggested concepts (energy comes from templates, sanitation is CF-002)", () => {
    const constants = load("src/feature/rawMaterialTransformation/constant/rawMaterialTransformation.constant.ts")
    assert.deepEqual(transformation.ADDITIONAL_COST_CATEGORIES, ["packaging", "other"])
    assert.equal("DEFAULT_COST_CONCEPTS" in constants, false)
    const page = fs.readFileSync(path.join(__dirname, "..", "src/feature/rawMaterialTransformation/page/createRawMaterialTransformation.page.tsx"), "utf8")
    assert.ok(page.includes("costs: [],"))
})

test("line defaults propose reception, washing and trimming and allow changing, removing and adding stages independently", () => {
    const main = { ...configuration, stages: [configuration.stages[0], configuration.stages[1], { stage: "trimming", templateId: 3, inputState: "frozen", capacityLbPerHour: 2000, conversionPercentage: 100 }] }
    const alternative = { ...configuration, id: 2, displayName: "Alternate trim", stages: [{ stage: "trimming", templateId: 4, inputState: "trimmed", capacityLbPerHour: 1500, conversionPercentage: 80 }] }
    const process = { ...configuration, id: 3, displayName: "Process", stages: [{ stage: "processing", templateId: 5, inputState: "frozen", capacityLbPerHour: 900, conversionPercentage: 100 }] }
    const catalog = { ...options, configurations: [main, alternative, process], templates: [...options.templates, ...[3, 4, 5].map(id => ({ ...options.templates[0], id, code: `LINE-${id}`, lineName: `Line ${id}` }))] }
    const before = JSON.stringify(catalog)
    const choices = util.operationLineChoices(catalog, main.sourceCode, main.targetCode)
    const defaults = util.defaultOperationLines(choices)
    assert.deepEqual(defaults.map(row => row.stage), ["reception", "washing", "trimming"])
    assert.deepEqual(defaults.map(row => row.key), ["1:reception", "1:washing", "1:trimming"])
    const defaultOperation = util.operationFromLines(defaults, choices, catalog)
    assert.equal(defaultOperation.stages.length, 3)
    assert.equal(transformation.transformationFormSchema.safeParse({ unprocessedCode: main.sourceCode, unprocessedName: "Raw", processedCode: main.targetCode, processedName: "Output", ingredientType: "fruit", inputQuantityPounds: 10000, inputCostPerPound: 1, freightPerPound: 0, yieldPercentage: 45, costs: [], operation: defaultOperation }).success, true)
    const changed = [...defaults.filter(row => row.stage !== "washing"), { id: "second-trim", key: "2:trimming" }, { id: "process", key: "3:processing" }]
    const operation = util.operationFromLines(changed, choices, catalog)
    assert.deepEqual(operation.stages.map(row => row.templateId), [1, 3, 4, 5])
    assert.deepEqual(operation.stages.filter(row => row.stage === "trimming").map(row => [row.capacityLbPerHour, row.conversionPercentage]), [[2000, 100], [1500, 80]])
    assert.equal(util.operationFromLines([], choices, catalog), null)
    assert.equal(util.operationFromLines([...defaults, { id: "empty", key: "" }], choices, catalog), null)
    assert.equal(util.operationFromLines([...defaults, defaults[0]], choices, catalog), null)
    assert.equal(JSON.stringify(catalog), before)
    assert.equal("hourlyCostGtq" in operation.stages[0], false)
})

test("default lines never guess templates, capacities or conversions when product parameters are missing or ambiguous", () => {
    const empty = util.defaultOperationLines([])
    assert.equal(empty.length, 3)
    assert.ok(empty.every(row => row.key === ""))
    const choices = util.operationLineChoices({ ...options, configurations: [configuration, { ...configuration, id: 2 }] }, configuration.sourceCode, configuration.targetCode)
    assert.ok(util.defaultOperationLines(choices).every(row => row.key === ""))
    assert.deepEqual(util.operationLineChoices(options, "OTHER", configuration.targetCode), [])
})

test("removing a saved line preserves remaining historical costs and rate even without current catalogs", () => {
    const saved = util.operationFromSnapshot(snapshot, 17)
    const rows = util.operationLinesFromSaved(saved).slice(1)
    const result = util.operationFromLines(rows, [], { configurations: [], templates: [], rate: null }, saved)
    assert.equal(result.mode, "saved")
    assert.equal(result.rateRevision, saved.rateRevision)
    assert.deepEqual(result.stages, [saved.stages[1]])
    assert.equal(saved.stages.length, 2)
})

test("line selection rejects mixed output states and duplicate template use in the same stage", () => {
    const alternative = { ...configuration, id: 2, targetState: "trimmed" }
    const catalog = { ...options, configurations: [configuration, alternative] }
    const choices = util.operationLineChoices(catalog, configuration.sourceCode, configuration.targetCode)
    assert.equal(util.operationFromLines([{ id: "a", key: "1:reception" }, { id: "b", key: "2:washing" }], choices, catalog), null)
    const sameState = { ...catalog, configurations: [configuration, { ...alternative, targetState: configuration.targetState }] }
    assert.equal(util.operationFromLines([{ id: "a", key: "1:reception" }, { id: "b", key: "2:reception" }], util.operationLineChoices(sameState, configuration.sourceCode, configuration.targetCode), sameState), null)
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
    assert.equal(schemas.operationRateSchema.safeParse({ gtqPerUsd: 8, rateDate: "2026-02-30", source: "Test", expectedVersion: 0 }).success, false)
    // Rendimiento = línea + SKU (en mayúsculas) + lb/h; sin origen, etapa ni estado de medida.
    const capacityValues = { templateId: 1, skuCode: " ptc-mango-6x48 ", capacityLbPerHour: 350, isPrimary: false, isActive: true }
    assert.equal(schemas.lineCapacityFormSchema.safeParse({ ...capacityValues, capacityLbPerHour: 0 }).success, false)
    assert.equal(schemas.lineCapacityFormSchema.safeParse({ ...capacityValues, skuCode: "  " }).success, false)
    assert.equal(schemas.lineCapacityFormSchema.safeParse({ ...capacityValues, skuCode: "X".repeat(61) }).success, false)
    assert.deepEqual(schemas.lineCapacityFormSchema.parse({ ...capacityValues, stage: "trimming", inputState: "washed" }), { ...capacityValues, skuCode: "PTC-MANGO-6X48" })
    assert.equal(schemas.lineCapacitySchema.safeParse(capacities[0]).success, true)
})

test("stages without a current line throughput are not offered as lines and are reported instead", () => {
    const missing = { ...options, configurations: [{ ...configuration, stages: [configuration.stages[0], { ...configuration.stages[1], capacityLbPerHour: null, inputState: null, capacityId: null, capacityRevision: null }] }] }
    assert.deepEqual(util.operationLineChoices(missing, "BAN-RAW", "BAN-FROZEN").map(row => row.key), ["1:reception"])
    assert.deepEqual(util.stagesMissingCapacity(missing, "BAN-RAW", "BAN-FROZEN").map(row => [row.key, row.template.code]), [["1:washing", "RMP"]])
    assert.equal(operationFromConfiguration(missing.configurations[0], missing), null)
    assert.deepEqual(util.stagesMissingCapacity(options, "BAN-RAW", "BAN-FROZEN"), [])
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
    test(`renders maintenance, empty capture and frozen calculation in ${language}`, async () => {
        const i18n = createInstance()
        await i18n.init({ lng: language, resources: { [language]: { translation: require(`../src/shared/i18n/locales/${language}/translation.json`) } }, interpolation: { escapeValue: false } })
        const componentLoad = loader({
            "@/shared/hook/useConfirm": { useConfirm: () => async () => true },
            "react-i18next": { useTranslation: () => ({ t: i18n.t.bind(i18n), i18n }) },
            "@/shared/auth/usePermission": { usePermission: () => ({ hasPermission: () => true }) },
            "@/feature/rawMaterialTransformation/api/rawMaterialTransformation.api": { previewTransformationAPI: async () => undefined },
            "@/feature/rawMaterialTransformation/api/unprocessedRawMaterial.api": { getUnprocessedRawMaterialsAPI: async () => ({ data: [source], meta: { page: 1, limit: 20, total: 1, totalPages: 1 } }), getUnprocessedRawMaterialAPI: async () => ({ data: source }),
                downloadUnprocessedRawMaterialsWorkbookAPI: async () => undefined, previewUnprocessedRawMaterialsBulkAPI: async () => undefined, confirmUnprocessedRawMaterialsBulkAPI: async () => undefined },
            "@/shared/api/bulkImport.api": { BulkImportApiError: class BulkImportApiError extends Error { rowErrors = [] } },
            "@/feature/rawMaterialTransformation/api/lineCapacity.api": { getLineCapacitiesForSkuAPI: async () => capacities,
                downloadLineCapacitiesWorkbookAPI: async () => undefined, previewLineCapacitiesBulkAPI: async () => undefined, confirmLineCapacitiesBulkAPI: async () => undefined, getLineCapacitiesAPI: async () => ({ data: capacities, meta: { page: 1, limit: 10, total: 2, totalPages: 1 } }),
                getLineCapacityAPI: async () => capacities[0], createLineCapacityAPI: async () => {}, updateLineCapacityAPI: async () => {} },
            "@/feature/rawMaterialTransformation/api/repackingCapacity.api": { getRepackingCapacitiesAPI: async () => [repacking], createRepackingCapacityAPI: async () => {}, updateRepackingCapacityAPI: async () => {} },
            "@/feature/processingCost/api/processingCost.api": { getProcessingCostsPaginatedAPI: async () => ({ data: [], meta: { page: 1, limit: 100, total: 0, totalPages: 0 } }) },
            "@/feature/presentation/api/presentation.api": { getPresentationsAPI: async () => ({ data: [] }) },
            "@/feature/rawMaterialTransformation/api/transformationConfiguration.api": { getOperationConfigurationsPaginatedAPI: async () => ({ data: [configuration], meta: { totalPages: 1 } }), getOperationConfigurationAPI: async () => configuration, getOperationOptionsAPI: async () => options, getOperationMaintenanceOptionsAPI: async () => options, getOperationRateAPI: async () => options.rate, saveOperationConfigurationAPI: async () => {}, saveOperationRateAPI: async () => {} },
        })
        const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } })
        client.setQueryData(["operationConfigurations", "paginated", 1, ""], { data: [configuration], meta: { totalPages: 1 } })
        client.setQueryData(["operationConfigurations", "detail", 1], configuration)
        client.setQueryData(["operationOptions"], options)
        client.setQueryData(["operationOptions", "maintenance"], options)
        client.setQueryData(["repackingCapacities"], [repacking])
        client.setQueryData(["presentations"], { data: [] })
        client.setQueryData(["operationRate"], options.rate)
        client.setQueryData(["lineCapacities", "sku", "BAN-FROZEN"], [capacities[0]])
        function render(Component, props, entry = "/admin/production-parameters", routePath = "*") {
            return renderToStaticMarkup(React.createElement(QueryClientProvider, { client }, React.createElement(MemoryRouter, { initialEntries: [entry] },
                React.createElement(Routes, {}, React.createElement(Route, { path: routePath, element: React.createElement(Component, props) })))))
        }
        const page = componentLoad("src/feature/rawMaterialTransformation/page/transformationConfigurations.page.tsx").TransformationConfigurationsPage
        const summary = componentLoad("src/feature/rawMaterialTransformation/component/operationSummary.component.tsx").OperationSummary
        const editor = componentLoad("src/feature/rawMaterialTransformation/component/operationConfigurationEditor.component.tsx").OperationConfigurationEditor
        const pageHtml = render(page, {})
        assert.ok(pageHtml.includes(configuration.displayName))
        assert.ok(pageHtml.includes(i18n.t("transformationOperation.rateTitle")))
        // En la vista de parámetros no aparece el botón "Parámetros por producto"; en Tasa de cambio sí, para volver.
        assert.equal(pageHtml.includes(i18n.t("transformationOperation.productParameters")), false)
        assert.ok(pageHtml.includes('href="/admin/production-parameters/1/edit?returnTo='))
        assert.ok(pageHtml.includes(i18n.t("transformationOperation.updateVariables")))
        assert.equal(pageHtml.includes('id="stage-capacity-0"'), false)
        assert.equal(pageHtml.includes('id="rate-gtqPerUsd"'), false)
        client.setQueryData(["operationConfigurations", "paginated", 3, "banana"], { data: [configuration], meta: { totalPages: 4 } })
        const searchedPage = render(page, {}, "/admin/production-parameters?search=banana&page=3")
        assert.ok(searchedPage.includes('value="banana"'))
        assert.ok(searchedPage.includes("%3Fsearch%3Dbanana%26page%3D3"))
        const editPage = componentLoad("src/feature/rawMaterialTransformation/page/editTransformationConfiguration.page.tsx").EditTransformationConfigurationPage
        const editHtml = render(editPage, {}, "/admin/production-parameters/1/edit?returnTo=%2Fadmin%2Fproduction-parameters%3Fsearch%3Dbanana%26page%3D3", "/admin/production-parameters/:configurationId/edit")
        assert.ok(editHtml.includes('href="/admin/production-parameters?search=banana&amp;page=3"'))
        assert.ok(editHtml.includes(i18n.t("transformationOperation.updateVariables")))
        assert.ok(editHtml.includes('id="stage-capacity-0"'))
        assert.equal(editHtml.includes('id="unprocessedCode"'), false)
        const ratePage = componentLoad("src/feature/rawMaterialTransformation/page/transformationExchangeRate.page.tsx").TransformationExchangeRatePage
        const rateHtml = render(ratePage, {}, "/admin/production-parameters/exchange-rate")
        assert.ok(rateHtml.includes('id="rate-gtqPerUsd"'))
        assert.ok(rateHtml.includes(i18n.t("transformationOperation.productParameters")))
        const summaryHtml = render(summary, { snapshot })
        assert.ok(summaryHtml.includes(i18n.t("transformationOperation.conversionYieldLabel", { value: (45).toLocaleString(i18n.language === "en" || String(i18n.language).startsWith("en") ? "en-US" : "es-GT") })))
        assert.ok(summaryHtml.includes("80%"))
        assert.ok(summaryHtml.includes("Synthetic rate"))
        assert.ok(summaryHtml.includes(i18n.t("transformationOperation.states.frozen")))
        const emptyEditor = render(editor, { templates: options.templates, onSaved() {}, onCancel() {} })
        assert.ok(emptyEditor.includes(i18n.t("transformationOperation.addStage", { stage: i18n.t("transformationOperation.stages.reception") })))
        assert.equal(emptyEditor.includes('value="45"'), false)
        assert.equal(emptyEditor.includes('value="20000"'), false)
        const populatedEditor = render(editor, { configuration, templates: options.templates, onSaved() {}, onCancel() {} })
        assert.ok(populatedEditor.includes(i18n.t("transformationOperation.capacity")))
        // Costo por etapa en vivo: Costo lb = B ÷ lb/h del SKU (conversión 100 %), con la Σ al final (B = Q1454, tasa 8).
        // Las dos etapas usan la línea RMP, que con BAN-FROZEN rinde 800 lb/h.
        const fmt = (value, decimals) => value.toLocaleString(i18n.language === "en" || String(i18n.language).startsWith("en") ? "en-US" : "es-GT", { maximumFractionDigits: decimals })
        const boardEditor = render(editor, { configuration, templates: options.templates, rate: options.rate, onSaved() {}, onCancel() {} })
        assert.ok(boardEditor.includes(i18n.t("transformationOperation.boardTitle")))
        assert.ok(boardEditor.includes(i18n.t("transformationOperation.boardTotal")))
        // Ya no hay % de conversión por etapa ni rendimiento de vista previa.
        assert.equal(boardEditor.includes(`id="config-preview-yield"`), false)
        assert.equal(/id="stage-conversion-\d"/.test(boardEditor), false)
        assert.ok(boardEditor.includes(fmt(800, 2)))
        assert.ok(boardEditor.includes(`Q ${fmt(1454 / 800, 4)}`))
        assert.ok(boardEditor.includes(`Q ${fmt(2 * 1454 / 800, 4)}`))
        assert.ok(boardEditor.includes(`$ ${fmt(1454 / 800 / 8, 6)}`))
        assert.ok(boardEditor.includes("Synthetic rate"))
        // Las lb/h se muestran del catálogo (línea + SKU), sin campos para escribirlas.
        assert.equal(/<input[^>]*id="stage-capacity-0"/.test(boardEditor), false)
        assert.equal(boardEditor.includes(`id="stage-state-0"`), false)
        assert.ok(boardEditor.includes(i18n.t("lineCapacity.inline.value", { value: fmt(800, 4), sku: "BAN-FROZEN" })))
        assert.ok(boardEditor.includes(i18n.t("lineCapacity.fromCatalog")))
        // Sin rendimiento: la captura se ofrece en la misma ruta, sin enlace a otra pantalla.
        client.setQueryData(["lineCapacities", "sku", "BAN-NEW"], [])
        const missingEditor = render(editor, { configuration: { ...configuration, targetCode: "ban-new" }, templates: options.templates, rate: options.rate, onSaved() {}, onCancel() {} })
        assert.ok(missingEditor.includes(i18n.t("lineCapacity.missingShort")))
        assert.ok(missingEditor.includes(i18n.t("lineCapacity.inline.save")))
        assert.ok(/<input[^>]*type="number"[^>]*name="capacityLbPerHour"/.test(missingEditor))
        assert.equal(missingEditor.includes('href="/admin/line-capacities/create?'), false)
        const capacitiesPage = componentLoad("src/feature/rawMaterialTransformation/page/lineCapacities.page.tsx").LineCapacitiesPage
        client.setQueryData(["lineCapacities", "paginated", "", 1, ""], { data: capacities, meta: { page: 1, limit: 10, total: 2, totalPages: 1 } })
        const capacitiesHtml = render(capacitiesPage, {}, "/admin/line-capacities")
        assert.ok(capacitiesHtml.includes(i18n.t("lineCapacity.title")))
        assert.ok(capacitiesHtml.includes('href="/admin/line-capacities/create"'))
        // Línea + SKU en la tabla, y la carga del archivo de planta en la misma pantalla.
        assert.ok(capacitiesHtml.includes("1REM2A") && capacitiesHtml.includes("PTC-MANGO-6X48"))
        assert.ok(capacitiesHtml.includes(i18n.t("lineCapacity.sku")))
        assert.ok(capacitiesHtml.includes(i18n.t("lineCapacity.bulk.title")))
        assert.equal(capacitiesHtml.includes(i18n.t("transformationOperation.states.raw_material")), false)
        // Reempaque vive en la misma pantalla: fila general marcada como provisional, costo/lb = Q/h ÷ lb/h (÷ tasa).
        assert.ok(capacitiesHtml.includes(i18n.t("lineCapacity.repacking.title")))
        assert.ok(capacitiesHtml.includes(i18n.t("lineCapacity.repacking.general")))
        assert.ok(capacitiesHtml.includes(i18n.t("lineCapacity.repacking.provisional")))
        assert.ok(capacitiesHtml.includes(`USD ${(0.1).toLocaleString(language === "en" || String(language).startsWith("en") ? "en-US" : "es-GT")}`))
        // El origen se elige del catálogo: no hay campos de texto libre para su código ni su nombre.
        client.setQueryData(["unprocessedRawMaterials", "search", "BAN-RAW"], { data: [source], meta: { page: 1, limit: 20, total: 1, totalPages: 1 } })
        const sourceEditor = render(editor, { configuration, templates: options.templates, rate: options.rate, onSaved() {}, onCancel() {} })
        assert.ok(sourceEditor.includes(i18n.t("transformationOperation.sourceMaterial")))
        assert.ok(!sourceEditor.includes(i18n.t("transformationOperation.source")))
        assert.ok(sourceEditor.includes(`id="config-sourceCode"`))
        assert.equal(sourceEditor.includes(`id="config-sourceName"`), false)
        assert.ok(sourceEditor.includes("BAN-RAW · Raw banana"))
        assert.ok(sourceEditor.includes(i18n.t("transformationOperation.sourceFromCatalog")))
        assert.equal(sourceEditor.includes(i18n.t("transformationOperation.sourceMissing", { code: "BAN-RAW" })), false)
        const createEditor = render(editor, { templates: options.templates, onSaved() {}, onCancel() {} })
        assert.equal(createEditor.includes(`id="config-sourceName"`), false)
        assert.ok(createEditor.includes(`id="config-targetCode"`))
        // Configuración antigua con un código que ya no está en el catálogo: aviso para elegir uno válido.
        client.setQueryData(["unprocessedRawMaterials", "search", "OLD-CODE"], { data: [{ ...source, code: "OLD-CODE-2" }], meta: { page: 1, limit: 20, total: 1, totalPages: 1 } })
        const legacyEditor = render(editor, { configuration: { ...configuration, sourceCode: "OLD-CODE" }, templates: options.templates, rate: options.rate, onSaved() {}, onCancel() {} })
        const escapeHtml = text => text.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/'/g, "&#x27;")
        assert.ok(legacyEditor.includes(escapeHtml(i18n.t("transformationOperation.sourceMissing", { code: "OLD-CODE" }))))
        assert.equal(legacyEditor.includes(i18n.t("transformationOperation.sourceFromCatalog")), false)
        const noRateEditor = render(editor, { configuration, templates: options.templates, rate: null, onSaved() {}, onCancel() {} })
        assert.ok(noRateEditor.includes(i18n.t("transformationOperation.boardNoRate")))
        assert.equal(noRateEditor.includes(`$ ${fmt(1454 / 800 / 8, 6)}`), false)
        assert.equal(summaryHtml.includes("transformationOperation."), false)
        const section = componentLoad("src/feature/rawMaterialTransformation/component/transformationOperationSection.component.tsx").TransformationOperationSection
        function SectionFixture({ selected = false }) {
            const form = useForm({ defaultValues: { unprocessedCode: selected ? configuration.sourceCode : "", processedCode: selected ? configuration.targetCode : "", unprocessedName: "", processedName: "", costs: [], operation: selected ? operationFromConfiguration(configuration, options) : null } })
            return React.createElement(section, { control: form.control, setValue: form.setValue, getValues: form.getValues, clearManualLabor() {}, snapshot: selected ? snapshot : undefined, isCalculating: false })
        }
        client.setQueryData(["operationOptions", "product", "", ""], options)
        client.setQueryData(["operationOptions", "product", "ban-raw", "ban-frozen"], { ...options, configurations: [configuration, { ...configuration, id: 99, displayName: "UNRELATED-PRODUCT", sourceCode: "OTHER", targetCode: "OTHER-OUT" }] })
        const emptyTransformation = render(SectionFixture, {})
        assert.ok(emptyTransformation.includes(i18n.t("transformationOperation.chooseProductFirst")))
        assert.equal(emptyTransformation.includes(configuration.displayName), false)
        const productTransformation = render(SectionFixture, { selected: true })
        assert.equal(productTransformation.includes("UNRELATED-PRODUCT"), false)
        assert.equal(productTransformation.includes('type="number"'), false)
        assert.equal(productTransformation.includes('id="config-displayName"'), false)
        assert.ok(productTransformation.includes('href="/admin/production-parameters/1/edit"'))
        const quantitySnapshot = { formulaVersion: 1, inputQuantityPounds: 10000, expectedOutputPounds: 4500, expectedLossPounds: 5500, totalCostUsd: 15161.1875, stages: [{ stage: "reception", estimatedHours: 0.5 }, { stage: "washing", estimatedHours: 5.625 }] }
        const QuantitySummary = componentLoad("src/feature/rawMaterialTransformation/component/transformationQuantitySummary.component.tsx").TransformationQuantitySummary
        const quantityHtml = render(QuantitySummary, { snapshot: quantitySnapshot })
        assert.ok(quantityHtml.includes(i18n.t("rawMaterialTransformation.quantity.output")))
        assert.ok(quantityHtml.includes("15,161.19"))
        assert.ok(quantityHtml.includes(`${new Intl.NumberFormat(language === "en" ? "en-US" : "es-GT", { maximumFractionDigits: 4 }).format(5.625)} h`))
        assert.ok(quantityHtml.includes(i18n.t("transformationOperation.stages.washing")))
        assert.equal(quantityHtml.includes("rawMaterialTransformation."), false)
        assert.ok(render(QuantitySummary, { snapshot: null }).includes(i18n.t("rawMaterialTransformation.quantity.missing")))
        const GeneralSection = componentLoad("src/feature/rawMaterialTransformation/component/transformationGeneralSection.component.tsx").TransformationGeneralSection
        function QuantityFormFixture() {
            const form = useForm({ defaultValues: { unprocessedCode: "RAW", processedCode: "OUT", costs: [] } })
            return React.createElement(GeneralSection, { control: form.control, register: form.register, setValue: form.setValue, errors: {} })
        }
        const quantityFormHtml = render(QuantityFormFixture, {})
        assert.ok(quantityFormHtml.includes('id="inputQuantityPounds"'))
        assert.ok(quantityFormHtml.includes('name="inputQuantityPounds"'))
        assert.ok(quantityFormHtml.includes(i18n.t("rawMaterialTransformation.form.inputQuantityPounds")))
        assert.equal(quantityFormHtml.includes('value="10000"'), false)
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
        const formValues = { unprocessedCode: configuration.sourceCode, unprocessedName: configuration.sourceName, processedCode: configuration.targetCode, processedName: configuration.targetName,
            ingredientType: "fruit", inputQuantityPounds: 10000, inputCostPerPound: 1.5, freightPerPound: 0, yieldPercentage: 45,
            costs: [{ category: "packaging", conceptName: "BAG-TEST", amount: 0, costBasis: "per_processed_pound" }, { category: "other", conceptName: "ELECTRICITY-TEST", amount: 0, costBasis: "per_processed_pound" }] }
        const formProps = { submitLabel: "SAVE-TEST", isSubmitting: false, onSubmit() {}, cancelTo: "/admin/raw-material-transformations" }
        const missingLaborHtml = render(Form, { ...formProps, defaultValues: formValues })
        assert.ok(missingLaborHtml.includes(i18n.t("transformationOperation.completeLines")))
        assert.ok(missingLaborHtml.includes('id="operation-line-0"'))
        assert.ok(missingLaborHtml.includes('id="operation-line-1"'))
        // La única ruta del producto tiene 2 etapas (recepción y lavado): se proponen exactamente esas.
        assert.equal(missingLaborHtml.includes('id="operation-line-2"'), false)
        // Ruta = fuente única de las etapas (2026-12-03): se muestra la ruta y sus etapas, sin agregar ni quitar líneas.
        assert.equal(missingLaborHtml.includes(i18n.t("transformationOperation.addLine")), false)
        assert.equal(missingLaborHtml.includes(i18n.t("transformationOperation.removeLine")), false)
        assert.ok(missingLaborHtml.includes(i18n.t("transformationOperation.routeLabel")))
        assert.ok(missingLaborHtml.includes(configuration.displayName))
        assert.equal(missingLaborHtml.includes(`>${i18n.t("rawMaterialTransformation.category.direct_labor")}</h2>`), false)
        assert.ok(missingLaborHtml.includes('name="costs.1.conceptName"'))
        assert.ok(missingLaborHtml.includes(`>${i18n.t("rawMaterialTransformation.category.other")}</h2>`))
        assert.match(missingLaborHtml, /type="submit"[^>]*disabled=""/)
        const legacyLaborHtml = render(Form, { ...formProps, defaultValues: { ...formValues, costs: [{ category: "direct_labor", conceptName: "LEGACY-LAVADO", amount: 12, costBasis: "per_processed_pound" }, ...formValues.costs] } })
        assert.ok(legacyLaborHtml.includes(i18n.t("transformationOperation.legacyLaborNotice")))
        assert.equal(legacyLaborHtml.includes('value="LEGACY-LAVADO"'), false)
        assert.equal(legacyLaborHtml.includes('name="costs.0.amount"'), false)
        assert.match(legacyLaborHtml, /type="submit"[^>]*disabled=""/)
        const appliedValues = { ...formValues, operation: operationFromConfiguration(configuration, options) }
        const calculation = { rawMaterialCostUsd: 3.333333333333, directLaborCostUsd: 0.247381944444, packagingCostUsd: 0, otherCostUsd: 0, processedCostUsd: 3.580715277778, catalogCostPerPound: 3.5807,
            operationSnapshot: snapshot, quantitySnapshot: { ...quantitySnapshot, totalCostUsd: 16113.21875 }, lines: [{ costUsdPerProcessedPound: 0 }, { costUsdPerProcessedPound: 0 }] }
        client.setQueryData(["rawMaterialTransformationPreview", JSON.stringify(transformation.toPreviewPayload(appliedValues))], { data: calculation })
        const automaticLaborHtml = render(Form, { ...formProps, defaultValues: appliedValues })
        assert.ok(automaticLaborHtml.includes(i18n.t("transformationOperation.automaticLaborHint")))
        assert.ok(automaticLaborHtml.includes(i18n.t("transformationOperation.hourlyCost")))
        assert.equal(automaticLaborHtml.includes(`>${i18n.t("rawMaterialTransformation.category.direct_labor")}</h2>`), false)
        assert.ok(automaticLaborHtml.includes('name="costs.1.conceptName"'))
        assert.ok(automaticLaborHtml.includes("16,113.22"))
        assert.doesNotMatch(automaticLaborHtml, /type="submit"[^>]*disabled=""/)
        if (process.env.LEGUMEX_OPERATION_REVIEW) {
            const directory = path.resolve(process.env.LEGUMEX_OPERATION_REVIEW)
            fs.mkdirSync(directory, { recursive: true })
            const assets = path.resolve("dist/assets")
            const css = require("node:url").pathToFileURL(path.join(assets, fs.readdirSync(assets).find(name => /^index-.*\.css$/.test(name)))).href
            for (const [name, html] of [["maintenance", pageHtml], ["editor", editHtml], ["empty", emptyEditor], ["summary", summaryHtml], ["rate", rateHtml], ["transformation", productTransformation], ["quantity", quantityHtml], ["quantity-form", quantityFormHtml], ["labor-missing", missingLaborHtml], ["labor-legacy", legacyLaborHtml], ["labor-automatic", automaticLaborHtml]]) {
                fs.writeFileSync(path.join(directory, `${language}-${name}.html`), `<!doctype html><html lang="${language}"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="${css}"><body class="bg-canvas text-ink-900"><main class="mx-auto max-w-6xl p-4"><h1 class="mb-4 text-xl font-semibold">${i18n.t("transformationOperation.title")}</h1>${html}</main></body></html>`)
            }
        }
        client.clear()
    })
}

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
    const parsed = transformation.toTransformationPayload({ unprocessedCode: "RAW", unprocessedName: "Raw", processedCode: "OUT", processedName: "Out", ingredientType: "fruit",
        inputCostPerPound: 0.3, freightPerPound: 0, yieldPercentage: 50, costs: [], inputQuantityPounds: 1000, expectedRevision: 3 })
    assert.equal(parsed.expectedRevision, 3)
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
