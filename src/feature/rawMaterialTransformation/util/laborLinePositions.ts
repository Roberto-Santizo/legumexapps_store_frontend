import type { LaborLine } from "@/feature/rawMaterialTransformation/schema/laborTemplate.schema"

const MAX_BULK = 500

// "1LNDTA006" + 38 -> 1LNDTA006 … 1LNDTA043 (conserva los ceros a la izquierda). Sin número al final o cantidad inválida -> [].
export function consecutivePositionCodes(firstCode: string, count: number): string[] {
    const match = /^(.*?)(\d+)$/.exec(firstCode.trim())
    if (!match || !Number.isInteger(count) || count < 1 || count > MAX_BULK) return []
    const [, prefix, digits] = match
    const start = Number(digits)
    return Array.from({ length: count }, (_, offset) => `${prefix}${String(start + offset).padStart(digits.length, "0")}`)
}

// Códigos repetidos dentro de la línea (bloquean guardar) y códigos que ya usa otra línea (aviso).
export function positionCodeConflicts(positions: { code?: string }[], otherLines: LaborLine[]) {
    const codes = positions.map(position => (position.code ?? "").trim().toLocaleUpperCase()).filter(Boolean)
    const repeated = [...new Set(codes.filter((code, index) => codes.indexOf(code) !== index))]
    const owners = new Map<string, string>()
    for (const line of otherLines) for (const position of line.positions) if (position.code?.trim()) owners.set(position.code.trim().toLocaleUpperCase(), line.code)
    const inOtherLines = [...new Set(codes)].filter(code => owners.has(code)).map(code => ({ code, line: owners.get(code) ?? "" }))
    return { repeated, inOtherLines }
}
