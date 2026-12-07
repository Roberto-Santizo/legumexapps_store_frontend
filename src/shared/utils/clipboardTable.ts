export function parseClipboardTable(text: string): string[][] {
    return text.split(/\r?\n/).map(row => row.split("\t").map(cell => cell.trim())).filter(row => row.some(Boolean))
}

export function parseSheetNumber(value: string): number | null {
    const text = value.trim().replace(/^[Q$]\s*/i, "")
    if (!/^[+-]?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(text)) return null
    const number = Number(text.replace(/,/g, ""))
    return Number.isFinite(number) ? number : null
}
