// Espejo de backend features/unit/constants/unitCatalog.ts, sincronizado a mano. Es la fuente de
// las opciones del selector "Unidad"; el backend resuelve displayName/unitType/baseFactor desde la key.
// Libra y onza con la libra legal (2026-12-28): 453.59237 g y 1/16 de libra con los 6 decimales de la columna.
import { LEGAL_POUND_GRAMS } from "@/shared/utils/legalPound"

export type UnitCatalogKey =
    | "gram"
    | "kilogram"
    | "pound"
    | "ounce"
    | "ton"
    | "milliliter"
    | "liter"
    | "gallon"
    | "piece"
    | "dozen"

export interface UnitCatalogEntry {
    key: UnitCatalogKey
    displayName: string
    unitType: "weight" | "volume" | "count"
    baseFactor: number
}

export const UNIT_CATALOG: UnitCatalogEntry[] = [
    { key: "gram", displayName: "Gramo", unitType: "weight", baseFactor: 1 },
    { key: "kilogram", displayName: "Kilogramo", unitType: "weight", baseFactor: 1000 },
    { key: "pound", displayName: "Libra", unitType: "weight", baseFactor: LEGAL_POUND_GRAMS },
    { key: "ounce", displayName: "Onza", unitType: "weight", baseFactor: Number((LEGAL_POUND_GRAMS / 16).toFixed(6)) },
    { key: "ton", displayName: "Tonelada", unitType: "weight", baseFactor: 1000000 },
    { key: "milliliter", displayName: "Mililitro", unitType: "volume", baseFactor: 1 },
    { key: "liter", displayName: "Litro", unitType: "volume", baseFactor: 1000 },
    { key: "gallon", displayName: "Galón", unitType: "volume", baseFactor: 3785.41 },
    { key: "piece", displayName: "Unidad", unitType: "count", baseFactor: 1 },
    { key: "dozen", displayName: "Docena", unitType: "count", baseFactor: 12 },
]

export const UNIT_CATALOG_KEYS = UNIT_CATALOG.map(entry => entry.key) as [UnitCatalogKey, ...UnitCatalogKey[]]

export function getUnitCatalogEntry(key: string): UnitCatalogEntry | undefined {
    return UNIT_CATALOG.find(entry => entry.key === key)
}
