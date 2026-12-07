import type { FieldError, FieldErrors, Path, PathValue, UseFormRegister, UseFormSetValue, UseFormWatch } from "react-hook-form"
import { useTranslation } from "react-i18next"
import { PROCESSING_COST_TYPES } from "../constant/processingCost.constant"
import type { UpdateProcessingCostInput } from "@/feature/processingCost/schema/processingCost.schema"
import { getFieldErrorMessage } from "@/shared/i18n/getFieldErrorMessage"
import { FormField } from "@/shared/component/formField.component"
import { Input } from "@/shared/component/input.component"
import { Select } from "@/shared/component/select.component"
import { toOptionalNumber } from "@/shared/form/toOptionalNumber"
import { TranslationSection } from "@/shared/component/translationSection.component"

type ProcessingCostFormProps<T extends UpdateProcessingCostInput> = {
    showStatus?: boolean
    register: UseFormRegister<T>
    errors: FieldErrors<T>
    watch: UseFormWatch<T>
    setValue: UseFormSetValue<T>
}

export function ProcessingCostForm<T extends UpdateProcessingCostInput>({
    register,
    errors,
    watch,
    setValue,
    showStatus = false,
}: Readonly<ProcessingCostFormProps<T>>) {
    const { t } = useTranslation()

    const calculationType = watch("calculationType" as Path<T>)
    const isPercentage = calculationType === "percentage"
    const isPallet = calculationType === "per_pallet"
    const isGtq = !isPercentage && watch("currency" as Path<T>) === "GTQ"

    return (
        <div>
            <div className="sm:max-w-xs">
                <FormField
                    label={t("processingCost.form.code")}
                    htmlFor="code"
                    error={errors.code ? t("processingCost.form.codeInvalid") : undefined}
                >
                    <Input id="code" placeholder="CF-001" hasError={!!errors.code} {...register("code" as Path<T>)} />
                </FormField>
            </div>
            <p className="mb-5 -mt-3 text-sm text-ink-600">{t("processingCost.form.codeHint")}</p>

            <FormField
                label={t("processingCost.form.displayName")}
                htmlFor="displayName"
                error={getFieldErrorMessage(t, errors.displayName as FieldError | undefined)}
                required
            >
                <Input id="displayName" hasError={!!errors.displayName} {...register("displayName" as Path<T>)} />
            </FormField>

            <FormField
                label={t("processingCost.form.costType")}
                htmlFor="costType"
                error={getFieldErrorMessage(t, errors.costType as FieldError | undefined)}
                required
            >
                <Select id="costType" hasError={!!errors.costType} defaultValue="manufacturing" {...register("costType" as Path<T>)}>
                    {/* Por pallet solo existe como Costo Distribución (se cobra únicamente si no es Ex Works). */}
                    {PROCESSING_COST_TYPES.filter(type => !isPallet || type === "distribution").map(type => (
                        <option key={type} value={type}>{t(`processingCost.form.costTypeOptions.${type}`)}</option>
                    ))}
                </Select>
            </FormField>

            <FormField
                label={t("processingCost.form.calculationType")}
                htmlFor="calculationType"
                error={getFieldErrorMessage(t, errors.calculationType as FieldError | undefined)}
                required
            >
                <Select
                    id="calculationType"
                    hasError={!!errors.calculationType}
                    defaultValue="per_weight"
                    {...register("calculationType" as Path<T>, {
                        onChange: event => {
                            if (event.target.value === "per_pallet") setValue("costType" as Path<T>, "distribution" as PathValue<T, Path<T>>, { shouldDirty: true })
                            if (event.target.value !== "percentage") return
                            setValue("currency" as Path<T>, "USD" as PathValue<T, Path<T>>, { shouldDirty: true, shouldValidate: true })
                            // Un porcentaje (p. ej. Contingencia) no es costo de fabricación: se sugiere "Otro".
                            if (watch("costType" as Path<T>) === "manufacturing") setValue("costType" as Path<T>, "other" as PathValue<T, Path<T>>, { shouldDirty: true })
                        },
                    })}
                >
                    <option value="per_weight">{t("processingCost.form.calculationTypeOptions.per_weight")}</option>
                    <option value="per_pallet">{t("processingCost.form.calculationTypeOptions.per_pallet")}</option>
                    <option value="percentage">{t("processingCost.form.calculationTypeOptions.percentage")}</option>
                </Select>
            </FormField>

            {!isPercentage && (
                <FormField
                    label={t("processingCost.form.currency")}
                    htmlFor="currency"
                    error={errors.currency ? t("processingCost.form.currencyPerWeightOnly") : undefined}
                    required
                >
                    <Select id="currency" hasError={!!errors.currency} defaultValue="USD" {...register("currency" as Path<T>)}>
                        <option value="USD">{t("processingCost.form.currencyOptions.USD")}</option>
                        <option value="GTQ">{t("processingCost.form.currencyOptions.GTQ")}</option>
                    </Select>
                </FormField>
            )}

            <FormField
                label={t(isPercentage ? "processingCost.form.valueLabelPercentage" : isPallet ? (isGtq ? "processingCost.form.valueLabelPerPalletGtq" : "processingCost.form.valueLabelPerPallet") : isGtq ? "processingCost.form.valueLabelPerWeightGtq" : "processingCost.form.valueLabelPerWeight")}
                htmlFor="value"
                error={errors.value?.type === "custom" ? t(isPallet ? "processingCost.form.palletValuePositive" : "processingCost.form.percentageLimit") : getFieldErrorMessage(t, errors.value as FieldError | undefined)}
                required
            >
                <Input
                    id="value"
                    type="number"
                    step="any"
                    hasError={!!errors.value}
                    {...register("value" as Path<T>, { setValueAs: toOptionalNumber })}
                />
            </FormField>
            <p className="mb-5 -mt-3 text-sm text-ink-600">
                {t(isPercentage ? "processingCost.form.valueHintPercentage" : isPallet ? "processingCost.form.valueHintPerPallet" : "processingCost.form.valueHintPerWeight")}
                {isGtq && <> {t("processingCost.form.valueHintGtq")}</>}
            </p>

            {showStatus && <label className="mb-5 flex min-h-11 items-center gap-2 text-sm text-ink-900">
                <input type="checkbox" {...register("isActive" as Path<T>)} />
                {t("common.active")}
            </label>}

            <FormField label={t("processingCost.form.reason")} htmlFor="reason" error={getFieldErrorMessage(t, errors.reason as FieldError | undefined)}>
                <Input id="reason" preserveCase maxLength={500} hasError={!!errors.reason} {...register("reason" as Path<T>)} />
            </FormField>
            <p className="mb-5 -mt-3 text-sm text-ink-600">{t("processingCost.form.reasonHint")}</p>

            <TranslationSection
                register={register}
                errors={errors}
                title={t("processingCost.form.translationSectionTitle")}
                hint={t("processingCost.form.translationSectionHint")}
                displayNameLabel={t("processingCost.form.displayNameEn")}
            />
        </div>
    )
}
