// Fixed consumption of each pallet material type (same rules as the backend): a box is 1 per box; the kit
// types are only the starting quantity when a material joins the Kit de paletizado, which then keeps its own.
// OTRO (labels and other materials) has no rule: its quantity comes from the formula or the association.
const TYPE_RULES = {
    CAJA: { quantityBasis: "per_box", quantityValue: 1 },
    TARIMA: { quantityBasis: "per_pallet", quantityValue: 1 },
    ESQUINERO: { quantityBasis: "per_pallet", quantityValue: 4 },
    STRETCH: { quantityBasis: "per_pallet", quantityValue: 93.3 },
} as const

export type PalletTypeConsumption = { quantityBasis: "per_box" | "per_pallet"; quantityValue: number }

export function typePalletConsumption(type: string | null | undefined): PalletTypeConsumption | null {
    return type && Object.hasOwn(TYPE_RULES, type) ? TYPE_RULES[type as keyof typeof TYPE_RULES] : null
}
