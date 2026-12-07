import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { useTranslation } from "react-i18next"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import type { z } from "zod"
import { operationRateSchema } from "@/feature/rawMaterialTransformation/schema/transformationOperation.schema"
import type { OperationRate } from "@/feature/rawMaterialTransformation/schema/transformationOperation.schema"
import { RateLargeChangeError, saveOperationRateAPI } from "@/feature/rawMaterialTransformation/api/transformationConfiguration.api"
import { RATE_CHANGE_CONFIRM_PERCENT, rateChangeNeedsConfirmation, rateChangePercent } from "@/feature/rawMaterialTransformation/constant/exchangeRate.constant"
import { Input } from "@/shared/component/input.component"
import { Button } from "@/shared/component/button.component"
import { FormField } from "@/shared/component/formField.component"
import { toOptionalNumber } from "@/shared/form/toOptionalNumber"
import { businessIsoDate } from "@/shared/format/businessDate"
import { numberLocale } from "@/shared/format/number"
import { showErrorToast } from "@/shared/i18n/showErrorToast"
import { getFieldErrorMessage } from "@/shared/i18n/getFieldErrorMessage"
import { useConfirm } from "@/shared/hook/useConfirm"

type RateForm = z.infer<typeof operationRateSchema>

export function OperationRateEditor({ rate }: Readonly<{ rate: OperationRate | null }>) {
    const { t, i18n } = useTranslation()
    const confirm = useConfirm()
    const queryClient = useQueryClient()
    const { register, handleSubmit, formState: { errors } } = useForm<RateForm>({ resolver: zodResolver(operationRateSchema),
        defaultValues: rate ? { gtqPerUsd: rate.gtqPerUsd, rateDate: rate.rateDate, source: rate.source, expectedVersion: rate.revision } : { expectedVersion: 0, rateDate: businessIsoDate(new Date()), source: "" } })
    // Un salto grande contra la tasa vigente suele ser un error de tecleo (7.08 por 7.80): se guarda solo si el usuario
    // lo confirma. El servidor repite la comprobación; si aun así la pide (otra tasa guardada entretanto), se pregunta.
    const confirmChange = (previous: number, next: number) => {
        const format = (value: number, digits: number) => value.toLocaleString(numberLocale(i18n.language), { maximumFractionDigits: digits })
        return confirm({ title: t("transformationOperation.rateLargeChangeTitle"), confirmLabel: t("transformationOperation.rateLargeChangeConfirm"),
            message: t("transformationOperation.rateLargeChangeMessage", { previous: format(previous, 6), next: format(next, 6),
                percent: format(rateChangePercent(previous, next), 2), threshold: RATE_CHANGE_CONFIRM_PERCENT }) })
    }
    const mutation = useMutation({ mutationFn: saveOperationRateAPI, onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: ["operationRate"] })
        queryClient.invalidateQueries({ queryKey: ["operationOptions"] })
    }, onError: async (error, values) => {
        if (!(error instanceof RateLargeChangeError) || values.confirmLargeChange) return showErrorToast(error)
        if (await confirmChange(rate?.gtqPerUsd ?? values.gtqPerUsd, values.gtqPerUsd)) mutation.mutate({ ...values, confirmLargeChange: true })
    } })
    const save = async (values: RateForm) => {
        const { confirmLargeChange: _ignored, ...fields } = values
        if (rate && rateChangeNeedsConfirmation(rate.gtqPerUsd, fields.gtqPerUsd)) {
            if (await confirmChange(rate.gtqPerUsd, fields.gtqPerUsd)) mutation.mutate({ ...fields, confirmLargeChange: true })
            return
        }
        mutation.mutate(fields)
    }
    return <div className="space-y-3">
        <h2 className="text-lg font-semibold text-ink-900">{t("transformationOperation.rateTitle")}</h2>
        <p className="text-sm text-ink-600">{t("transformationOperation.rateHint")}</p>
        <div className="grid gap-x-4 sm:grid-cols-3">
            {(["gtqPerUsd", "rateDate", "source"] as const).map(field => <FormField key={field} label={t(`transformationOperation.${field}`)} htmlFor={`rate-${field}`} required
                error={errors[field] ? (field === "gtqPerUsd" ? getFieldErrorMessage(t, errors[field]) : t("transformationOperation.validation")) : undefined}>
                <Input id={`rate-${field}`} type={field === "gtqPerUsd" ? "number" : field === "rateDate" ? "date" : "text"} step={field === "gtqPerUsd" ? "any" : undefined}
                    max={field === "rateDate" ? businessIsoDate(new Date()) : undefined} {...register(field, field === "gtqPerUsd" ? { setValueAs: toOptionalNumber } : {})} />
            </FormField>)}
        </div>
        <Button disabled={mutation.isPending} onClick={handleSubmit(save)}>{mutation.isPending ? t("common.loading") : t("transformationOperation.saveRate")}</Button>
        {mutation.isSuccess && <p role="status" className="text-sm text-ink-600">{t("transformationOperation.rateSaved")}</p>}
    </div>
}
