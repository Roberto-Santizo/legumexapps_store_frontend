import { laborTemplateFormSchema } from "../schema/laborTemplate.schema"
import type { OperationConfiguration, OperationConfigurationValues } from "../schema/transformationOperation.schema"
import { businessIsoDate } from "@/shared/format/businessDate"
import { copyName } from "@/shared/utils/copyName"

export function copyLaborTemplate(detail: unknown, suffix: string) {
    const values = laborTemplateFormSchema.parse(detail)
    return { ...values, code: "", displayName: copyName(values.displayName, suffix, 160), changeReason: "", expectedVersion: 0, effectiveFrom: businessIsoDate() }
}

export function copyOperationConfiguration(source: OperationConfiguration, suffix: string): OperationConfigurationValues {
    return { displayName: copyName(source.displayName, suffix, 120), sourceCode: source.sourceCode, sourceName: source.sourceName,
        targetCode: source.targetCode, targetName: source.targetName, targetState: source.targetState, isActive: source.isActive, expectedVersion: 0,
        stages: source.stages.map(({ stage, templateId, conversionPercentage }) => ({ stage, templateId, conversionPercentage })) }
}
