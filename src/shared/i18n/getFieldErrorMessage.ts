import type { TFunction } from "i18next"
import type { FieldError } from "react-hook-form"

export function getFieldErrorMessage(t: TFunction, error: FieldError | undefined): string | undefined {
    if (!error) return undefined
    // Zod v4's resolver keeps the issue code and default message, but not its minimum metadata.
    const minimumCharacters = error.type === "too_small"
        ? error.message?.match(/^Too small: expected string to have >=(\d+) characters$/)?.[1]
        : undefined
    if (minimumCharacters) return t("errors.zod.minimumCharacters", { minimum: Number(minimumCharacters) })
    // parseExactNumber devuelve NaN cuando el número escrito no se puede conservar exacto.
    if (error.type === "invalid_type" && /received NaN/i.test(error.message ?? "")) return t("errors.zod.tooManyDigits")
    if (error.message && /^[a-zA-Z]\w*(?:\.\w+)+$/.test(error.message)) {
        const translated = t(error.message, { defaultValue: "" })
        if (translated) return translated
    }
    return t(`errors.zod.${error.type}`, { defaultValue: t("common.invalidField") })
}
