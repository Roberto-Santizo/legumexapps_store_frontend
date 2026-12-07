import type { OperationConfiguration, OperationOptions, OperationSnapshot, ProductStateValue, ResolvedOperationStage, TransformationOperation } from "@/feature/rawMaterialTransformation/schema/transformationOperation.schema"
import { OPERATION_SETTINGS_PATH } from "@/feature/rawMaterialTransformation/constant/transformationOperation.constant"
import { DEFAULT_OPERATION_STAGES, MAX_OPERATION_LINES, OPERATION_STAGES } from "@/feature/rawMaterialTransformation/schema/transformationOperation.schema"

export function operationSettingsReturnTo(value: string | null): string {
    if (!value?.startsWith(`${OPERATION_SETTINGS_PATH}?`)) return OPERATION_SETTINGS_PATH
    const url = new URL(value, "https://legumex.invalid")
    return url.origin === "https://legumex.invalid" && url.pathname === OPERATION_SETTINGS_PATH && !url.hash ? `${url.pathname}${url.search}` : OPERATION_SETTINGS_PATH
}

export function matchingOperationConfigurations(options: OperationOptions, sourceCode: string, targetCode: string) {
    const normalize = (value: string) => value.trim().toLowerCase()
    return options.configurations.filter(row => row.isActive && normalize(row.sourceCode) === normalize(sourceCode) && normalize(row.targetCode) === normalize(targetCode))
}
export function operationFromSnapshot(snapshot: OperationSnapshot, transformationId: number): TransformationOperation {
    return { mode: "saved", savedTransformationId: transformationId, configurationId: snapshot.configuration.id, configurationRevision: snapshot.configuration.revision,
        rateRevision: snapshot.rate.revision, sourceCode: snapshot.configuration.sourceCode, targetCode: snapshot.configuration.targetCode,
        stages: snapshot.stages.map(stage => ({ stage: stage.stage, templateRevision: stage.templateRevision, capacityLbPerHour: stage.capacityLbPerHour, conversionPercentage: stage.conversionPercentage,
            ...(stage.configurationId != null ? { configurationId: stage.configurationId, configurationRevision: stage.configurationRevision, templateId: stage.templateId } : {}) })) }
}

// Etapa con rendimiento vigente en el catálogo (las que no lo tienen no se pueden elegir).
export type CapacityStage = Omit<ResolvedOperationStage, "capacityLbPerHour" | "inputState"> & { capacityLbPerHour: number; inputState: ProductStateValue }
export type OperationLineChoice = {
    key: string
    configuration: OperationConfiguration
    parameter: CapacityStage
    template: OperationOptions["templates"][number]
}
const hasCapacity = (stage: ResolvedOperationStage): stage is CapacityStage => stage.capacityLbPerHour !== null && stage.inputState !== null
export type OperationLineDraft = { id: string; stage?: OperationConfiguration["stages"][number]["stage"]; key: string }

export function operationLineChoices(options: OperationOptions, sourceCode: string, targetCode: string): OperationLineChoice[] {
    return matchingOperationConfigurations(options, sourceCode, targetCode).flatMap(configuration => configuration.stages.flatMap(parameter => {
        const template = options.templates.find(row => row.id === parameter.templateId)
        return template && hasCapacity(parameter) ? [{ key: `${configuration.id}:${parameter.stage}`, configuration, parameter, template }] : []
    }))
}

// Etapas configuradas para el producto que no se pueden usar porque falta su rendimiento por línea.
export function stagesMissingCapacity(options: OperationOptions, sourceCode: string, targetCode: string) {
    return matchingOperationConfigurations(options, sourceCode, targetCode).flatMap(configuration => configuration.stages.flatMap(parameter => {
        const template = options.templates.find(row => row.id === parameter.templateId)
        return template && !hasCapacity(parameter) ? [{ key: `${configuration.id}:${parameter.stage}`, stage: parameter.stage, template }] : []
    }))
}

export function defaultOperationLines(choices: OperationLineChoice[]): OperationLineDraft[] {
    // Una sola ruta para el producto: se proponen todas sus etapas (p. ej. proceso y túnel), en orden de etapa.
    const routes = new Set(choices.map(row => row.configuration.id))
    if (routes.size === 1) return OPERATION_STAGES.flatMap(stage => choices.filter(row => row.parameter.stage === stage)
        .map(row => ({ id: `default-${row.key}`, stage, key: row.key })))
    const complete = [...new Set(choices.map(row => row.configuration.id))].filter(id =>
        DEFAULT_OPERATION_STAGES.every(stage => choices.some(row => row.configuration.id === id && row.parameter.stage === stage)))
    return DEFAULT_OPERATION_STAGES.map(stage => {
        const matching = choices.filter(row => row.parameter.stage === stage)
        const preferred = complete.length === 1 ? matching.find(row => row.configuration.id === complete[0]) : undefined
        return { id: `default-${stage}`, stage, key: preferred?.key ?? (matching.length === 1 ? matching[0].key : "") }
    })
}

export function operationLinesFromSaved(operation: TransformationOperation): OperationLineDraft[] {
    return operation.stages.map((row, index) => ({ id: `saved-${index}`, stage: row.stage, key: `${row.configurationId ?? operation.configurationId}:${row.stage}` }))
}

export function operationFromLines(rows: OperationLineDraft[], choices: OperationLineChoice[], options: OperationOptions,
    saved?: TransformationOperation | null): TransformationOperation | null {
    if (!rows.length || rows.length > MAX_OPERATION_LINES || rows.some(row => !row.key) || new Set(rows.map(row => row.key)).size !== rows.length) return null
    if (saved?.mode === "saved") {
        const previous = operationLinesFromSaved(saved)
        const stages = rows.map(row => saved.stages[previous.findIndex(item => item.key === row.key)])
        if (stages.every(Boolean)) return { ...saved, stages: stages.map(row => ({ ...row })) }
    }
    if (!options.rate) return null
    const selected = rows.map(row => choices.find(choice => choice.key === row.key))
    if (selected.some(row => !row)) return null
    const complete = selected as OperationLineChoice[]
    const first = complete[0].configuration
    if (complete.some(row => row.configuration.targetState !== first.targetState)
        || new Set(complete.map(row => `${row.parameter.stage}:${row.template.id}`)).size !== complete.length) return null
    return {
        mode: "current", configurationId: first.id, configurationRevision: first.revision, rateRevision: options.rate.revision,
        sourceCode: first.sourceCode, targetCode: first.targetCode,
        stages: complete.map(row => ({ stage: row.parameter.stage, templateRevision: row.template.revision,
            capacityLbPerHour: row.parameter.capacityLbPerHour, conversionPercentage: row.parameter.conversionPercentage,
            configurationId: row.configuration.id, configurationRevision: row.configuration.revision, templateId: row.template.id })),
    }
}
