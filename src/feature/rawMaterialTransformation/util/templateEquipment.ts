import type { DepreciationCategory } from "../constant/depreciation.constant"
import type { LaborTemplateValues } from "../schema/laborTemplate.schema"

// Vacío = undefined (toOptionalNumber). NaN NO es vacío: es un número escrito con más dígitos de los que se
// conservan exactos (parseExactNumber) y debe marcarse como error, nunca descartarse como "sin energía".
const blank = (value: number | undefined) => value === undefined

export function energyPayload(value: LaborTemplateValues["energy"]) {
    return !value || (blank(value.powerKw) && blank(value.energyRateGtqPerKwh))
        ? null
        : { powerKw: value.powerKw!, energyRateGtqPerKwh: value.energyRateGtqPerKwh! }
}

// Categoría "No aplica" = sin depreciación (el esquema ya rechazó "No aplica" con montos capturados).
export function depreciationPayload(value: LaborTemplateValues["depreciation"]) {
    if (!value || !value.category) return null
    return { category: value.category as DepreciationCategory, assetCostGtq: value.assetCostGtq!, residualValueGtq: value.residualValueGtq!,
        annualRatePercent: value.annualRatePercent!, hoursPerYear: value.hoursPerYear! }
}

// Valores iniciales del formulario: sin categoría, un 0 en horas/año (u otro monto) es un valor por defecto, no un
// dato capturado; se muestra vacío para no disparar el "todo o nada".
export function initialDepreciation(value: LaborTemplateValues["depreciation"] | null | undefined): LaborTemplateValues["depreciation"] {
    if (value?.category) return value
    const clean = (item: number | undefined | null) => item == null || item === 0 ? undefined : item
    return { category: "", assetCostGtq: clean(value?.assetCostGtq), residualValueGtq: clean(value?.residualValueGtq),
        annualRatePercent: clean(value?.annualRatePercent), hoursPerYear: clean(value?.hoursPerYear) }
}

// Form estimate only; persisted transformation costs are calculated by the backend.
export function depreciationHourly(value: LaborTemplateValues["depreciation"]) {
    const payload = depreciationPayload(value)
    if (!payload || [payload.assetCostGtq, payload.residualValueGtq, payload.annualRatePercent, payload.hoursPerYear].some(item => !Number.isFinite(item)) || payload.hoursPerYear <= 0) return null
    const annual = (payload.assetCostGtq - payload.residualValueGtq) * payload.annualRatePercent / 100
    return { annual, hourly: annual / payload.hoursPerYear }
}
