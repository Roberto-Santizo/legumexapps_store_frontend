import type { FieldError, FieldErrors } from "react-hook-form"
import { useTranslation } from "react-i18next"
import { getFieldErrorMessage } from "@/shared/i18n/getFieldErrorMessage"

type Props = { errors: FieldErrors; labels: Record<string, string>; reasons?: string[]; show: boolean }

export function MissingFieldsNotice({ errors, labels, reasons = [], show }: Readonly<Props>) {
    const { t } = useTranslation()
    if (!show) return null
    const missing = new Set<string>()
    function visit(error: unknown, label: string) {
        if (!error || typeof error !== "object") return
        if ("type" in error || "message" in error) {
            const fieldError = error as FieldError
            const value = fieldError.ref?.value
            const isEmpty = fieldError.type === "required"
                || typeof value === "string" && value.trim() === ""
                || fieldError.type === "invalid_type" && fieldError.message?.includes("received undefined")
            const detail = !isEmpty && fieldError.type ? getFieldErrorMessage(t, fieldError) : undefined
            missing.add(detail ? t("common.fieldWithError", { field: label, detail }) : label)
        }
        for (const [key, child] of Object.entries(error)) {
            if (["type", "message", "ref", "types"].includes(key)) continue
            visit(child, /^\d+$/.test(key) ? t("common.fieldRow", { field: label, row: Number(key) + 1 }) : label)
        }
    }
    for (const [key, error] of Object.entries(errors)) visit(error, labels[key] ?? key)
    reasons.filter(Boolean).forEach(reason => missing.add(reason))
    if (!missing.size) return null
    return <p role="alert" className="mb-4 break-words rounded-control border border-warning-border bg-warning-bg p-3 text-sm text-ink-900">
        {t("common.missingToSave", { fields: [...missing].join(", ") })}
    </p>
}
