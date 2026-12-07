import { parseClipboardTable, parseSheetNumber } from "@/shared/utils/clipboardTable"
import { laborLineSchema } from "../schema/laborTemplate.schema"
import type { LaborTemplateValues } from "../schema/laborTemplate.schema"

export type PasteIssue = { row: number; reason: "header" | "columns" | "code" | "jobTitle" | "limit" | "salary" | "bonus" }
export type PasteReport = { added: number; updated: number; issues: PasteIssue[] }
type Position = LaborTemplateValues["positions"][number]
const positionSchema = laborLineSchema.shape.positions.element

function rows(text: string, columns: number, issues: PasteIssue[]) {
    return parseClipboardTable(text).flatMap((cells, index) => {
        const row = index + 1
        if (index === 0 && !/\d$/.test(cells[0] ?? "")) { issues.push({ row, reason: "header" }); return [] }
        if (cells.length !== columns) { issues.push({ row, reason: "columns" }); return [] }
        const parsed = positionSchema.safeParse({ code: cells[0], jobTitle: cells[1] })
        if (!parsed.success) {
            for (const error of parsed.error.issues) issues.push({ row, reason: error.path[0] === "code" ? "code" : "jobTitle" })
            return []
        }
        return [{ ...parsed.data, row, cells }]
    })
}

export function pasteLinePositions(text: string, available: number) {
    const issues: PasteIssue[] = [], positions: { code: string; jobTitle: string }[] = []
    for (const item of rows(text, 2, issues)) {
        if (positions.length >= available) { issues.push({ row: item.row, reason: "limit" }); continue }
        positions.push({ code: item.code, jobTitle: item.jobTitle })
    }
    return { positions, added: positions.length, updated: 0, issues }
}

export function pasteTemplatePositions(text: string, current: Position[], benefitCodes: string[]) {
    const issues: PasteIssue[] = [], positions = current.map(row => ({ ...row, applicableBenefitCodes: [...row.applicableBenefitCodes] }))
    const titleChanges: { code: string; from: string; to: string }[] = []
    let added = 0, updated = 0
    for (const item of rows(text, 4, issues)) {
        const index = positions.findIndex(row => row.code.trim().toUpperCase() === item.code)
        if (index < 0 && positions.length >= 500) { issues.push({ row: item.row, reason: "limit" }); continue }
        const salary = parseSheetNumber(item.cells[2]), bonus = parseSheetNumber(item.cells[3])
        if (salary === null || salary < 0 || salary > 1_000_000 || Math.abs(salary * 100 - Math.round(salary * 100)) > 1e-6) issues.push({ row: item.row, reason: "salary" })
        if (bonus === null || bonus < 0 || bonus > 1_000_000 || Math.abs(bonus * 100 - Math.round(bonus * 100)) > 1e-6) issues.push({ row: item.row, reason: "bonus" })
        const change = { jobTitle: item.jobTitle, salaryMonthlyGtq: salary ?? Number.NaN, bonusMonthlyGtq: bonus ?? Number.NaN }
        if (index >= 0 && positions[index].jobTitle !== item.jobTitle) titleChanges.push({ code: item.code, from: positions[index].jobTitle, to: item.jobTitle })
        if (index >= 0) { positions[index] = { ...positions[index], ...change }; updated++ }
        else { positions.push({ code: item.code, ...change, isActive: true, applicableBenefitCodes: [...benefitCodes] }); added++ }
    }
    return { positions, added, updated, issues, titleChanges }
}
