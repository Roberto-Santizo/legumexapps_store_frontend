
const currencyFormatter = new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
})

export function formatCurrency(value: number): string {
    return currencyFormatter.format(value)
}

const compactCurrencyFormatter = new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    notation: "compact",
    maximumFractionDigits: 1,
})

export function formatCompactCurrency(value: number): string {
    return compactCurrencyFormatter.format(value)
}

// Montos por unidad de hasta 4 decimales (ganancia por libra): nunca se redondea lo que escribió gerencia.
const unitAmountFormatter = new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 4,
})

export function formatUnitAmount(value: number): string {
    return unitAmountFormatter.format(value)
}

// Costo unitario del catálogo (USD por libra, por pallet o por unidad): muestra todos sus decimales reales
// (hasta 12, lo que guarda la base) para que un costo pequeño como 0.00004 nunca se vea como $0.00.
const unitCostFormatter = new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 12,
})

export function formatUnitCost(value: number): string {
    return unitCostFormatter.format(value)
}
