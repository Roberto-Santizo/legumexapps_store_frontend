import { z } from "zod"

// Mismo validador que el servidor (shared/schemas/decimalInput.schema.ts, auditoría de costos 2026-11-30): un
// valor que su columna no guarda exacto se rechaza con un mensaje claro; nunca se redondea en silencio.
// scale = decimales de la columna DECIMAL(p, scale). El texto que no sobrevive intacto la conversión llega como NaN
// (shared/form/parseExactNumber.ts).
export const COST_INPUT_STEP = 1e-12

// multipleOf tolera colas binarias (1000.3000000000001 tiene 13 decimales y pasaba); fitsScale exige que el
// número SEA el de un decimal con `scale` decimales (reauditoría 3). Misma regla que el servidor.
export function fitsScale(value: number, scale: number): boolean {
    return !Number.isFinite(value) || Number(value.toFixed(scale)) === value
}

export function decimalInputSchema(options: { scale: 2 | 4 | 6 | 8 | 12; max: number; positive?: boolean }) {
    const base = z.number().finite()
    const message = `errors.zod.maxDecimals${options.scale}`
    return (options.positive ? base.positive() : base.nonnegative()).max(options.max)
        .multipleOf(10 ** -options.scale, message)
        .refine(value => fitsScale(value, options.scale), { message })
}

// Costos del catálogo: DECIMAL(24,12); tope de negocio 999,999 por unidad de costeo.
export const costAmountSchema = decimalInputSchema({ scale: 12, max: 999_999 })
