import { packagingName } from "@/shared/i18n/packagingName"
import { packagingQuantity } from "./quotePackagingQuantity"
import type { QuoteLine } from "../schema/quote.schema"

export type ProductionMaterial = { catalog: "raw" | "ingredient" | "packaging"; code?: string; name: string; group?: string | null; percentage?: number; perUnitGrams?: number; quantity: number | null; unit: "kg" | "units" | string }
export function productionMaterials(line: QuoteLine, language?: string) {
    const { breakdown } = line
    const raw: ProductionMaterial[] = breakdown.rawMaterials.map(row => ({
        catalog: "raw", code: row.code, name: row.displayName, percentage: row.percentage, perUnitGrams: row.gramsPerUnit,
        quantity: row.gramsPerUnit == null ? null : row.gramsPerUnit * line.totalUnits / 1000, unit: "kg",
    }))
    const ingredients: ProductionMaterial[] = (breakdown.ingredients ?? []).map(row => ({ catalog: "ingredient", code: row.code, name: row.displayName, perUnitGrams: row.gramsPerUnit, quantity: row.gramsPerUnit * line.totalUnits / 1000, unit: "kg" }))
    const unit: ProductionMaterial[] = (breakdown.unitMaterials ?? []).map(row => ({ catalog: "packaging", code: row.code, name: packagingName(row, language), group: row.optionGroup, quantity: packagingQuantity({ ...row, totalUnits: line.totalUnits }), unit: "units" }))
    const intermediate: ProductionMaterial[] = (breakdown.intermediateMaterials ?? []).map(row => ({ catalog: "packaging", code: row.code, name: packagingName(row, language), group: row.optionGroup, quantity: packagingQuantity(row), unit: "units" }))
    const pallet: ProductionMaterial[] = breakdown.palletMaterials.map(row => ({ catalog: "packaging", code: row.code, name: packagingName(row, language), group: row.optionGroup, quantity: packagingQuantity({ ...row, requestedPallets: line.requestedPallets }), unit: "units" }))
    return { raw, ingredients, unit, intermediate, pallet }
}

export type ProductionSupply = NonNullable<QuoteLine["breakdown"]["rawMaterialSupply"]>[number]

// Materia prima a transformar o comprar de una línea, tal como la calculó el backend al cotizar (nunca se recalcula
// aquí). null = la cotización no trae el cálculo (guardada antes del 2026-12-28, o un jugo en litros).
export function productionSupply(line: QuoteLine): ProductionSupply[] | null {
    return line.breakdown.rawMaterialSupply ?? null
}

// Solo una línea con materia prima por peso (gramos por unidad) lleva este cálculo; los jugos van en litros y nunca lo
// traen. Misma regla del backend (rawMaterialSupply.ts::rawMaterialPounds): sin peso no hay libras que transformar.
export function expectsProductionSupply(line: QuoteLine): boolean {
    return line.breakdown.rawMaterials.some(raw => raw.gramsPerUnit != null)
}

export type ConsolidatedSupply = { supply: ProductionSupply["supply"]; code: string; name: string; pounds: number; lossPounds?: number; outputs: string[] }
const SUPPLY_ORDER: Record<ProductionSupply["supply"], number> = { transformed: 0, imported: 1, untracked: 2 }

// Total del pedido: la materia prima de origen a transformar se suma por código de ORIGEN (dos PCS del mismo origen
// suman), y las PCI a comprar o sin transformación, por código de la materia prima. Sin código no se agrupa: dos
// nombres iguales no son por fuerza el mismo material. Las líneas sin el cálculo no se suman; se cuentan para avisar.
export function consolidateProductionSupply(lines: QuoteLine[]): { rows: ConsolidatedSupply[]; missingLines: number } {
    const totals = new Map<string, ConsolidatedSupply>()
    let missingLines = 0
    for (const line of lines) {
        const supply = productionSupply(line)
        if (!supply) {
            if (expectsProductionSupply(line)) missingLines++
            continue
        }
        for (const row of supply) {
            const transformation = row.supply === "transformed" ? row.transformation : undefined
            const code = transformation ? transformation.sourceCode : row.code ?? ""
            const key = code ? `${row.supply}:${code}` : `unknown:${totals.size}`
            const pounds = transformation ? transformation.inputPounds : row.requiredPounds
            const existing = totals.get(key)
            if (!existing) {
                totals.set(key, { supply: row.supply, code, name: transformation ? transformation.sourceName : row.displayName, pounds,
                    ...(transformation ? { lossPounds: transformation.lossPounds } : {}), outputs: transformation && row.code ? [row.code] : [] })
                continue
            }
            existing.pounds += pounds
            if (transformation) existing.lossPounds = (existing.lossPounds ?? 0) + transformation.lossPounds
            if (transformation && row.code && !existing.outputs.includes(row.code)) existing.outputs.push(row.code)
        }
    }
    return { rows: [...totals.values()].sort((a, b) => SUPPLY_ORDER[a.supply] - SUPPLY_ORDER[b.supply]), missingLines }
}

export function consolidateProductionMaterials(lines: QuoteLine[], language?: string): ProductionMaterial[] {
    const totals = new Map<string, ProductionMaterial>()
    for (const line of lines) for (const row of Object.values(productionMaterials(line, language)).flat()) {
        // Missing codes are deliberately not consolidated: equal names need not mean equal materials.
        const key = row.code ? `${row.catalog}:${row.code}:${row.unit}` : `unknown:${totals.size}`
        const existing = totals.get(key)
        if (existing) existing.quantity = existing.quantity == null || row.quantity == null ? null : existing.quantity + row.quantity
        else totals.set(key, { ...row, percentage: undefined, perUnitGrams: undefined, group: undefined })
    }
    return [...totals.values()]
}
