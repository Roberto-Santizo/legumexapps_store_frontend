import { LEGAL_POUND_GRAMS } from "@/shared/utils/legalPound"

// Ayudante del peso neto (2026-12-28): se guarda en gramos con 6 decimales, pero el empaque lo dice en oz, lb o kg.
// La conversión es exacta: aritmética entera en microgramos (sin errores de coma flotante), libra legal y onza =
// 1/16 de libra, y la séptima cifra se redondea a la mitad hacia arriba, igual que el servidor y PostgreSQL.
// Así 16 oz dan 453.59237 g y 12 oz 340.194278 g.
export type WeightConversionUnit = "oz" | "lb" | "kg"

export const WEIGHT_CONVERSION_UNITS: readonly WeightConversionUnit[] = ["oz", "lb", "kg"]

const MICROGRAMS_PER_GRAM = 1_000_000n
const MICROGRAMS_PER_POUND = BigInt(Math.round(LEGAL_POUND_GRAMS * 1_000_000))
// Microgramos por unidad como fracción [numerador, denominador]: la onza no es entera (28,349,523.125 µg).
const MICROGRAMS_PER_UNIT: Record<WeightConversionUnit, readonly [bigint, bigint]> = {
    oz: [MICROGRAMS_PER_POUND, 16n],
    lb: [MICROGRAMS_PER_POUND, 1n],
    kg: [1_000_000_000n, 1n],
}
// Tope del esquema: 99,999,999.999999 g.
const MAX_MICROGRAMS = 99_999_999_999_999n
const AMOUNT_PATTERN = /^(\d*)(?:\.(\d{1,6}))?$/

// Gramos exactos para guardar, o null si la cantidad no es un número positivo con hasta 6 decimales.
export function toExactGrams(amount: string, unit: WeightConversionUnit): number | null {
    const match = AMOUNT_PATTERN.exec(amount.trim())
    if (!match) return null
    const [, integer = "", fraction = ""] = match
    if (!integer && !fraction) return null
    const [perUnit, divisor] = MICROGRAMS_PER_UNIT[unit]
    const numerator = BigInt(`${integer}${fraction}` || "0") * perUnit
    const denominator = 10n ** BigInt(fraction.length) * divisor
    const micrograms = (2n * numerator + denominator) / (2n * denominator)
    if (micrograms <= 0n || micrograms > MAX_MICROGRAMS) return null
    const grams = micrograms / MICROGRAMS_PER_GRAM
    const rest = (micrograms % MICROGRAMS_PER_GRAM).toString().padStart(6, "0")
    return Number(`${grams}.${rest}`)
}
