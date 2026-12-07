// Copia a mano de backend constants/exchangeRate.constant.ts (decisión del dueño, 2026-11-30): el dólar suele
// estar entre 7.65 y 8 y nunca pasa de 9. Fuera de 7–9 es un error de tecleo; dentro, un cambio de más del 3 %
// contra la tasa vigente pide confirmación. El servidor aplica la misma regla.
export const MIN_GTQ_PER_USD = 7
export const MAX_GTQ_PER_USD = 9
export const MAX_GTQ_PER_USD_DECIMALS = 6
export const RATE_CHANGE_CONFIRM_PERCENT = 3

export function rateChangePercent(previous: number, next: number): number {
    return Math.abs(next - previous) / previous * 100
}

// Misma comparación exacta que el servidor (Decimal): |nuevo − vigente| × 100 > 3 × vigente, con las tasas en
// millonésimas enteras (la captura admite 6 decimales), sin redondear el porcentaje: 7.000033 → 7.210034
// (3.00000014 %) pide confirmación, 7.8 → 8.034 (3 % exacto) no.
export function rateChangeNeedsConfirmation(previous: number, next: number): boolean {
    const previousMicros = Math.round(previous * 1e6)
    const nextMicros = Math.round(next * 1e6)
    return Math.abs(nextMicros - previousMicros) * 100 > RATE_CHANGE_CONFIRM_PERCENT * previousMicros
}
