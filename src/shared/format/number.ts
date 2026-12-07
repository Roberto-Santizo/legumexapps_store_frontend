const numberFormatter = new Intl.NumberFormat("es-GT", {
    maximumFractionDigits: 0,
})

export function formatNumber(value: number): string {
    return numberFormatter.format(value)
}

// Formato numérico único en toda la app: español usa el de Guatemala (20,000.50), igual que la hoja técnica;
// inglés el de EE. UU. Evita mezclar "20.000" con "2,200" o "0,0928" con "Q997.44".
export function numberLocale(language?: string): string {
    return language?.toLowerCase().startsWith("en") ? "en-US" : "es-GT"
}
