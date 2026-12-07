// Captura EXACTA de números (auditoría de costos, 2026-11-30). Un número de JavaScript no conserva todas las
// cifras: "99999.123456789012" se convertiría en 99999.123456789 y "1000.00000000000001" en 1000. Si el texto
// escrito no sobrevive INTACTO la conversión, se devuelve NaN, que el esquema rechaza con
// errors.zod.tooManyDigits; nunca se recorta en silencio. Un valor que ya es número (React Hook Form lo pasa así
// al cargar o resetear un formulario) se devuelve tal cual.

// Forma canónica "dígitos e exponente" de un número escrito en decimal o notación científica: 7.80 → "78e-1",
// 0.00004 → "4e-5", 1e-7 → "1e-7"; así se comparan el texto y el número sin depender del formato.
function canonical(text: string): string {
    const [mantissa = "", exponentText = "0"] = text.trim().replace(/^[+-]/, "").toLowerCase().split("e")
    const [integer = "", fraction = ""] = mantissa.split(".")
    let digits = `${integer}${fraction}`.replace(/^0+/, "")
    let exponent = Number(exponentText) - fraction.length
    while (digits.endsWith("0")) { digits = digits.slice(0, -1); exponent += 1 }
    return digits ? `${text.trim().startsWith("-") ? "-" : ""}${digits}e${exponent}` : "0"
}

export function parseExactNumber(value: string | number): number {
    if (typeof value === "number") return value
    const parsed = Number(value)
    if (!Number.isFinite(parsed)) return parsed
    return canonical(value) === canonical(String(parsed)) ? parsed : Number.NaN
}

// Reemplazo exacto de { valueAsNumber: true }: vacío → NaN (mismo comportamiento que antes) y un texto que no
// sobrevive intacto la conversión también → NaN, en vez de aceptar 1000 por "1000.00000000000001".
export function toExactNumberOrNaN(value: string | number): number {
    return value === "" ? Number.NaN : parseExactNumber(value)
}
