// Mirrors the backend catalog. Rates above these references remain editable.
export const DEPRECIATION_CATEGORIES = [
    { code: "buildings", maxAnnualRatePercent: 5 },
    { code: "plantations", maxAnnualRatePercent: 15 },
    { code: "installations_furniture", maxAnnualRatePercent: 20 },
    { code: "machinery_vehicles", maxAnnualRatePercent: 20 },
    { code: "computer_equipment", maxAnnualRatePercent: 33.33 },
    { code: "tools", maxAnnualRatePercent: 25 },
    { code: "breeding_livestock", maxAnnualRatePercent: 25 },
    { code: "other_movables", maxAnnualRatePercent: 10 },
] as const

export type DepreciationCategory = typeof DEPRECIATION_CATEGORIES[number]["code"]
export const MAX_HOURS_PER_YEAR = 8784

// Tipo de recurso de la plantilla (columna "Tipo de Recurso" de la hoja técnica). energy = Recurso Energético: sin puestos ni turno.
export const TEMPLATE_RESOURCE_TYPES = ["labor", "equipment", "energy"] as const
export type TemplateResourceType = typeof TEMPLATE_RESOURCE_TYPES[number]
