import type { FieldError, FieldErrors, Path, PathValue, UseFormRegister, UseFormSetValue } from "react-hook-form"
import { useTranslation } from "react-i18next"
import type { UpdatePresentationInput } from "@/feature/presentation/schema/presentation.schema"
import { PresentationWeightConverter } from "@/feature/presentation/component/presentationWeightConverter.component"
import { getFieldErrorMessage } from "@/shared/i18n/getFieldErrorMessage"
import { FormField } from "@/shared/component/formField.component"
import { Input } from "@/shared/component/input.component"
import { toOptionalNumber } from "@/shared/form/toOptionalNumber"

type PresentationFormProps<T extends UpdatePresentationInput> = {
    register: UseFormRegister<T>
    setValue: UseFormSetValue<T>
    errors: FieldErrors<T>
}

export function PresentationForm<T extends UpdatePresentationInput>({
    register,
    setValue,
    errors,
}: Readonly<PresentationFormProps<T>>) {
    const { t } = useTranslation()

    return (
        <div>
            <FormField
                label={t("presentation.form.displayLabel")}
                htmlFor="displayLabel"
                error={getFieldErrorMessage(t, errors.displayLabel as FieldError | undefined)}
                required
            >
                <Input id="displayLabel" hasError={!!errors.displayLabel} {...register("displayLabel" as Path<T>)} />
            </FormField>

            <FormField
                label={t("presentation.form.netWeightGrams")}
                htmlFor="netWeightGrams"
                error={getFieldErrorMessage(t, errors.netWeightGrams as FieldError | undefined)}
                required
            >
                <Input
                    id="netWeightGrams"
                    type="number"
                    step="any"
                    min="0"
                    inputMode="decimal"
                    hasError={!!errors.netWeightGrams}
                    {...register("netWeightGrams" as Path<T>, { setValueAs: toOptionalNumber })}
                />
                <p className="mt-1.5 text-sm text-ink-600">{t("presentation.form.netWeightGramsHint")}</p>
                <PresentationWeightConverter
                    onUse={grams => setValue("netWeightGrams" as Path<T>, grams as PathValue<T, Path<T>>, { shouldDirty: true, shouldValidate: true })}
                />
            </FormField>
            <FormField label={t("presentation.form.netVolumeMl")} htmlFor="netVolumeMl" error={getFieldErrorMessage(t, errors.netVolumeMl as FieldError | undefined)}>
                <Input id="netVolumeMl" type="number" min="0" step="0.001" {...register("netVolumeMl" as Path<T>, { setValueAs: value => value === "" ? null : Number(value) })} />
                <p className="mt-1.5 text-sm text-ink-600">{t("presentation.form.netVolumeMlHint")}</p>
            </FormField>
        </div>
    )
}
