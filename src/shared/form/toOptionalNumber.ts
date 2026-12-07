import { parseExactNumber } from "./parseExactNumber"

export function toOptionalNumber(value: string | number): number | undefined {
    return value === "" ? undefined : parseExactNumber(value)
}
