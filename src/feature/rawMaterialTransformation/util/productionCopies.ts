import { laborTemplateFormSchema } from "../schema/laborTemplate.schema"
import { businessIsoDate } from "@/shared/format/businessDate"
import { copyName } from "@/shared/utils/copyName"

export function copyLaborTemplate(detail: unknown, suffix: string) {
    const values = laborTemplateFormSchema.parse(detail)
    return { ...values, code: "", displayName: copyName(values.displayName, suffix, 160), changeReason: "", expectedVersion: 0, effectiveFrom: businessIsoDate() }
}
