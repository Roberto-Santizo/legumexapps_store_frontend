import type { ProcessingCostSnapshot } from "../schema/processingCost.schema"
import { numberLocale } from "@/shared/format/number"

export function revisionValue(snapshot: ProcessingCostSnapshot, language: string): string {
    const percentage = snapshot.calculationType === "percentage"
    const value = snapshot.currency === "GTQ" && !percentage ? snapshot.valueGtq ?? snapshot.value : snapshot.value
    const digits = snapshot.currency === "GTQ" && !percentage ? 8 : 4
    const formatted = Number(value).toLocaleString(numberLocale(language), { minimumFractionDigits: digits, maximumFractionDigits: digits })
    return percentage ? `${formatted}%` : `${snapshot.currency} ${formatted}`
}

export function revisionChanges(before: ProcessingCostSnapshot | null, after: ProcessingCostSnapshot) {
    if (!before) return []
    return (["displayName", "code", "costType", "calculationType", "isActive", "translations"] as const)
        .filter(field => JSON.stringify(before[field]) !== JSON.stringify(after[field]))
        .map(field => ({ field, before: before[field], after: after[field] }))
}
