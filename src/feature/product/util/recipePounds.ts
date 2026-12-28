import { LEGAL_POUND_GRAMS } from "@/shared/utils/legalPound"

// Receta por caja en libras (2026-12-10). Mismas reglas que el backend (shared/utils/recipePounds.util):
// peso de la caja = unidades por caja × peso neto ÷ 453.59237 (libra legal); la suma de la receta puede diferir 0.5 %.
export const GRAMS_PER_POUND = LEGAL_POUND_GRAMS
export const RECIPE_TOLERANCE_PERCENT = 0.5

export function boxWeightPounds(unitsPerBox: number | null | undefined, netWeightGrams: number | null | undefined): number | null {
    const units = Number(unitsPerBox), grams = Number(netWeightGrams)
    if (!Number.isFinite(units) || !Number.isFinite(grams) || units <= 0 || grams <= 0) return null
    return units * grams / GRAMS_PER_POUND
}

// Libras para mostrar: hasta 4 decimales, sin ceros de más (18, 1.44, 0.0625).
export function formatPounds(value: number): number {
    return Math.round(value * 10_000) / 10_000
}

// % del peso de la caja, con 2 decimales.
export function poundsShare(pounds: number, boxPounds: number): number {
    return Math.round(pounds / boxPounds * 10_000) / 100
}
