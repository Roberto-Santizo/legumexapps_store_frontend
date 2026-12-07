import { forwardRef } from "react"
import type { InputHTMLAttributes, ReactNode } from "react"
import { useTranslation } from "react-i18next"
import { Lock, Wheat } from "lucide-react"
import type { Control, FieldError, FieldErrors, UseFormRegister, UseFormSetValue } from "react-hook-form"
import { useWatch } from "react-hook-form"
import { TransformationSourceSelect } from "@/feature/rawMaterialTransformation/component/transformationSourceSelect.component"
import { TransformationOutputSelect } from "@/feature/rawMaterialTransformation/component/transformationOutputSelect.component"
import type { TransformationFormValues } from "@/feature/rawMaterialTransformation/schema/rawMaterialTransformation.schema"
import { transformationFieldError } from "@/feature/rawMaterialTransformation/util/transformationFieldError"
import { Card } from "@/shared/component/card.component"
import { FormField } from "@/shared/component/formField.component"
import { Input } from "@/shared/component/input.component"
import { toOptionalNumber } from "@/shared/form/toOptionalNumber"

type Props = {
    control: Control<TransformationFormValues>
    register: UseFormRegister<TransformationFormValues>
    setValue: UseFormSetValue<TransformationFormValues>
    errors: FieldErrors<TransformationFormValues>
    // En edición, el origen actual cuenta como propio y no como "otra" transformación.
    currentSourceId?: number
    currentTransformationId?: number
}

// Campo numérico de importe: todo se ingresa en USD, así que la moneda se muestra como etiqueta fija.
export const UsdInput = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement> & { hasError?: boolean }>(function UsdInput(props, ref) {
    return (
        <div className="relative">
            <span className="pointer-events-none absolute inset-y-0 left-4 flex items-center text-ink-600" aria-hidden="true">$</span>
            {/* Al entrar se selecciona el valor: escribir 0.01 sobre un 0 no deja "00.01". */}
            <Input ref={ref} type="number" step="any" min="0" inputMode="decimal" className="pl-8 pr-14" {...props}
                onFocus={event => { event.currentTarget.select(); props.onFocus?.(event) }} />
            <span className="pointer-events-none absolute inset-y-0 right-4 flex items-center text-xs font-semibold text-ink-600" aria-hidden="true">USD</span>
        </div>
    )
})

export function SectionHeading({ icon, title, hint, aside }: Readonly<{ icon: ReactNode; title: string; hint?: string; aside?: ReactNode }>) {
    return (
        <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-control border border-line bg-customize-mint text-brand-700 dark:text-brand-300" aria-hidden="true">
                    {icon}
                </span>
                <div>
                    <h2 className="text-lg font-semibold text-ink-900">{title}</h2>
                    {hint && <p className="text-sm text-ink-600">{hint}</p>}
                </div>
            </div>
            {aside}
        </div>
    )
}

export function TransformationGeneralSection({ control, register, setValue, errors, currentSourceId, currentTransformationId }: Readonly<Props>) {
    const { t } = useTranslation()
    const unprocessedCode = useWatch({ control, name: "unprocessedCode" }) ?? ""
    const error = (field: keyof TransformationFormValues) => transformationFieldError(t, errors[field] as FieldError | undefined)
    const numberOptions = { setValueAs: toOptionalNumber }

    return (
        <Card>
            <SectionHeading icon={<Wheat size={20} />} title={t("rawMaterialTransformation.form.generalTitle")} hint={t("rawMaterialTransformation.form.generalHint")} />

            <div className="grid gap-x-6 md:grid-cols-2">
                <div className="md:col-span-2">
                    <FormField label={t("rawMaterialTransformation.form.unprocessedSource")} htmlFor="unprocessedCode" error={error("unprocessedCode") ?? error("inputCostPerPound")} required>
                        <TransformationSourceSelect setValue={setValue} initialCode={unprocessedCode} currentSourceId={currentSourceId}
                            hasError={!!errors.unprocessedCode || !!errors.inputCostPerPound} />
                    </FormField>
                </div>

                <TransformationOutputSelect control={control} register={register} setValue={setValue} errors={errors} currentTransformationId={currentTransformationId} />

            </div>

            {/* Flete, rendimiento y cantidad van juntos: la cantidad solo alimenta la estimación
                (salida, merma, horas y costo total), nunca el costo por libra. */}
            <div className="grid gap-x-6 md:grid-cols-3">
                <FormField label={t("rawMaterialTransformation.form.freightPerPound")} htmlFor="freightPerPound" error={error("freightPerPound")} required>
                    <UsdInput id="freightPerPound" hasError={!!errors.freightPerPound} {...register("freightPerPound", numberOptions)} />
                    <p className="mt-1.5 text-xs text-ink-600">{t("rawMaterialTransformation.form.freightHint")}</p>
                </FormField>
                {/* La recuperación es única por materia prima de origen: se muestra aquí y solo se edita allá. */}
                <FormField label={t("rawMaterialTransformation.form.yieldPercentage")} htmlFor="yieldPercentage" error={errors.yieldPercentage ? t("rawMaterialTransformation.form.yieldFromSource") : undefined} required>
                    <div className="relative">
                        <Input id="yieldPercentage" type="number" readOnly aria-readonly="true" tabIndex={-1} className="pr-10" hasError={!!errors.yieldPercentage}
                            aria-describedby="yieldPercentageHint" {...register("yieldPercentage", numberOptions)} />
                        <span className="pointer-events-none absolute inset-y-0 right-4 flex items-center text-ink-600" aria-hidden="true">%</span>
                    </div>
                    <p id="yieldPercentageHint" className="mt-1.5 flex items-center gap-1.5 text-xs text-ink-600"><Lock size={12} aria-hidden="true" />{t("rawMaterialTransformation.form.yieldReadOnly")}</p>
                </FormField>
                <FormField label={t("rawMaterialTransformation.form.inputQuantityPounds")} htmlFor="inputQuantityPounds" error={error("inputQuantityPounds")} required>
                    <div className="relative">
                        <Input id="inputQuantityPounds" type="number" step="any" min="0" max="9999999999" inputMode="decimal" className="pr-12"
                            aria-required="true" aria-describedby="inputQuantityPoundsHint" hasError={!!errors.inputQuantityPounds}
                            {...register("inputQuantityPounds", numberOptions)} />
                        <span className="pointer-events-none absolute inset-y-0 right-4 flex items-center text-ink-600" aria-hidden="true">lb</span>
                    </div>
                    <p id="inputQuantityPoundsHint" className="mt-1.5 text-xs text-ink-600">{t("rawMaterialTransformation.form.quantityHint")}</p>
                </FormField>
            </div>
        </Card>
    )
}
