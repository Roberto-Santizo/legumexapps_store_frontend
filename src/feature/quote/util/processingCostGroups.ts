import type { QuoteLine } from "../schema/quote.schema"

type Breakdown = QuoteLine["breakdown"]
type WeightCost = NonNullable<Breakdown["processingCosts"]>[number]
type PercentageCost = NonNullable<Breakdown["percentageCosts"]>[number]
type PalletCost = NonNullable<Breakdown["palletCosts"]>[number]
type CostEntry = { kind: "per_pallet"; line: PalletCost } | { kind: "per_weight"; line: WeightCost } | { kind: "percentage"; line: PercentageCost }
type CostGroup = { type: "manufacturing" | "distribution" | "sales" | "other" | "unclassified"; entries: CostEntry[]; subtotal: number }

// Display subtotals only: the quote totals and each frozen line amount remain authoritative.
export function groupProcessingCosts(breakdown: Pick<Breakdown, "processingCosts" | "percentageCosts" | "palletCosts">): CostGroup[] {
    const entries: CostEntry[] = [
        ...(breakdown.processingCosts ?? []).map(line => ({ kind: "per_weight" as const, line })),
        ...(breakdown.palletCosts ?? []).map(line => ({ kind: "per_pallet" as const, line })),
        ...(breakdown.percentageCosts ?? []).map(line => ({ kind: "percentage" as const, line })),
    ]
    return (["manufacturing", "distribution", "sales", "other", "unclassified"] as const).map(type => {
        const grouped = entries.filter(({ line }) => (line.costType ?? "unclassified") === type)
        // Each server amount is already rounded to four decimal places.
        const subtotal = grouped.reduce((sum, { line }) => sum + Math.round(line.lineTotal * 10_000), 0) / 10_000
        return { type, entries: grouped, subtotal }
    }).filter(group => group.entries.length > 0)
}

export function processingCostLabel(line: Pick<WeightCost, "code" | "displayName">): string {
    return [line.code, line.displayName].filter(Boolean).join(" · ")
}
