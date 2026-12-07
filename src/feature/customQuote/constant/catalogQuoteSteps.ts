export const catalogSteps = ["category", "subCategory", "presentation", "mix", "packaging", "result"] as const
export type CatalogStep = typeof catalogSteps[number]
