import { conversionFollowsYield, conversionIsDerived } from "@/feature/rawMaterialTransformation/schema/transformationOperation.schema"
import type { LineCapacityFormValues, OperationConfigurationValues } from "@/feature/rawMaterialTransformation/schema/transformationOperation.schema"

// transformationLineCapacities.capacityLbPerHour es DECIMAL(16,4): el valor que se llena ya va redondeado a lo que se guarda.
const CAPACITY_DECIMALS = 4
const isPositive = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value) && value > 0
const roundCapacity = (value: number) => Math.round(value * 10 ** CAPACITY_DECIMALS) / 10 ** CAPACITY_DECIMALS

type Input = {
    manHours: unknown                     // HH de la hoja técnica (columna Cantidad, unidad HH)
    finishedPounds: unknown               // libras terminadas de esa fila (columna Unidades terminadas)
    inputState: LineCapacityFormValues["inputState"]
    targetState: OperationConfigurationValues["targetState"] | undefined
    recoveryPercentage: unknown           // recuperación de la materia prima de origen
    conversionPercentage?: unknown        // % propio de la etapa, solo para estados intermedios
}

// Hoja técnica: costo/lb = Q/h × HH ÷ lb terminadas. Sistema: costo/lb = Q/h ÷ (A × % ÷ 100).
// Iguales cuando las lb terminadas por hora C = lb terminadas ÷ HH, y A = C ÷ (% ÷ 100) según el estado medido.
export function capacityFromManHours({ manHours, finishedPounds, inputState, targetState, recoveryPercentage, conversionPercentage }: Input) {
    if (!isPositive(manHours) || !isPositive(finishedPounds)) return null
    const finishedPoundsPerHour = finishedPounds / manHours
    // Materia prima -> recuperación del origen; estado de salida -> 100 %; intermedio -> % propio de la etapa.
    const percentage = conversionFollowsYield(inputState) ? recoveryPercentage
        : targetState && conversionIsDerived(inputState, targetState) ? 100 : conversionPercentage
    if (!isPositive(percentage) || percentage > 100) return null
    const capacityLbPerHour = roundCapacity(finishedPoundsPerHour / (percentage / 100))
    return { finishedPoundsPerHour, capacityLbPerHour, percentage }
}

// Costo por libra con cada fórmula, para mostrar que coinciden (hasta el redondeo de la columna).
export function manHourCostCheck(hourlyCostGtq: number, manHours: number, finishedPounds: number, capacityLbPerHour: number, percentage: number) {
    return { sheetGtqPerPound: hourlyCostGtq * manHours / finishedPounds, systemGtqPerPound: hourlyCostGtq / (capacityLbPerHour * percentage / 100) }
}
