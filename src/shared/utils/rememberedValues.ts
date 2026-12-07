const PREFIX = "legumex.remember."

export function readRemembered(key: string): string | undefined {
    try {
        return localStorage.getItem(`${PREFIX}${key}`) ?? undefined
    } catch {
        return undefined
    }
}

export function writeRemembered(key: string, value: string): void {
    try {
        localStorage.setItem(`${PREFIX}${key}`, value)
    } catch {
        return undefined
    }
}
