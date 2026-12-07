import { numberLocale } from "@/shared/format/number"
// Costo USD/lb de una materia prima de origen: guarda 12 decimales; se muestran hasta 6.
export function formatSourceCost(value: number, language: string): string {
    return value.toLocaleString(numberLocale(language), { style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: 6 })
}
