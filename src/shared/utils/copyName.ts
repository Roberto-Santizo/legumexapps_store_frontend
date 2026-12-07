export function copyName(name: string, suffix: string, maxLength: number): string {
    return `${name.trim().slice(0, Math.max(0, maxLength - suffix.length)).trimEnd()}${suffix}`.slice(0, maxLength)
}
