// Un concepto de la transformación que ya cubre un "Costo adicional" de fabricación (CF-001/002/003) se
// cobraría dos veces: una dentro del costo de la MP procesada y otra en cada cotización. Solo avisa.
export type ManufacturingCost = { code: string | null; displayName: string; isActive: boolean; costType: string }

const normalize = (text: string) => text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase()
const MIN_WORD_LENGTH = 5

export function overlappingManufacturingCost<T extends ManufacturingCost>(conceptName: string, costs: readonly T[]): T | null {
    const words = normalize(conceptName).split(/[^a-z0-9]+/).filter(word => word.length >= MIN_WORD_LENGTH)
    if (!words.length) return null
    return costs.find(cost => cost.isActive && cost.costType === "manufacturing"
        && words.some(word => normalize(cost.displayName).includes(word))) ?? null
}
