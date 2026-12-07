import { parseExactNumber } from "./parseExactNumber"

export function toNullableNumber(value: string | number): number | null {
    return value === "" ? null : parseExactNumber(value)
}
