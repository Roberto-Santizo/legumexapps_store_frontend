// Vista previa del pizarrón de producción para una etapa: C = A × % / 100 y Costo lb = B ÷ C.
// Solo informa mientras se edita la configuración; el costo que se guarda lo calcula el servidor
// (transformationOperationCalculation.ts) con decimales exactos al usarla en una transformación.
export type OperationStagePreview = { equivalentLbPerHour: number; costGtqPerPound: number; costUsdPerPound: number | null }

const isPositive = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value) && value > 0

export function operationStagePreview(capacityLbPerHour: unknown, conversionPercentage: unknown, hourlyCostGtq: unknown, gtqPerUsd?: unknown): OperationStagePreview | null {
    if (!isPositive(capacityLbPerHour) || !isPositive(conversionPercentage) || conversionPercentage > 100) return null
    if (typeof hourlyCostGtq !== "number" || !Number.isFinite(hourlyCostGtq) || hourlyCostGtq < 0) return null
    const equivalentLbPerHour = capacityLbPerHour * conversionPercentage / 100
    const costGtqPerPound = hourlyCostGtq / equivalentLbPerHour
    return { equivalentLbPerHour, costGtqPerPound, costUsdPerPound: isPositive(gtqPerUsd) ? costGtqPerPound / gtqPerUsd : null }
}

// B de la plantilla: mano de obra + energía + depreciación (un Equipo como el túnel solo tiene energía).
export function templateHourlyCost(template: { hourlyCostGtq: number; totalHourlyCostGtq?: number }): number {
    return template.totalHourlyCostGtq ?? template.hourlyCostGtq
}

// Σ del pizarrón: suma solo las etapas completas; null si ninguna lo está.
export function operationBoardTotal(previews: (OperationStagePreview | null)[]) {
    const complete = previews.filter((preview): preview is OperationStagePreview => preview !== null)
    if (!complete.length) return null
    const gtq = complete.reduce((sum, preview) => sum + preview.costGtqPerPound, 0)
    const usd = complete.every(preview => preview.costUsdPerPound !== null) ? complete.reduce((sum, preview) => sum + (preview.costUsdPerPound ?? 0), 0) : null
    return { costGtqPerPound: gtq, costUsdPerPound: usd, completeStages: complete.length }
}
