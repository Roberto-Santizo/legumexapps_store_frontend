import type { JuiceRow } from "../schema/juice.schema"

// Integer millionths of a percent match the precision accepted by the backend.
export function mixTotalUnits(rows: JuiceRow[]): number {
    return rows.filter(row => row.isActive).reduce((sum, row) => sum + Math.round(Number(row.percentage) * 1000000), 0)
}
