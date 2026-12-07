import { useWatch, type UseFormReturn } from "react-hook-form"
import { useTranslation } from "react-i18next"
import type { LaborTemplateValues } from "../schema/laborTemplate.schema"
import { DEPRECIATION_CATEGORIES, MAX_HOURS_PER_YEAR } from "../constant/depreciation.constant"
import { depreciationHourly } from "../util/templateEquipment"
import { formatGtq } from "../util/laborTemplateForm"
import { toOptionalNumber } from "@/shared/form/toOptionalNumber"
import { FormField } from "@/shared/component/formField.component"
import { Input } from "@/shared/component/input.component"
import { Select } from "@/shared/component/select.component"

export function LaborTemplateEquipmentFields({ form }: Readonly<{ form: UseFormReturn<LaborTemplateValues> }>) {
    const { t } = useTranslation()
    const energy = useWatch({ control: form.control, name: "energy" })
    const depreciationValue = useWatch({ control: form.control, name: "depreciation" })
    const errors = form.formState.errors
    const fieldError = (invalid: unknown) => invalid ? t("laborTemplate.invalidValue") : undefined
    // Depreciación: cada campo muestra su propio mensaje (faltante, residual > costo, categoría requerida…).
    const depreciationErrors = errors.depreciation as Partial<Record<"root" | "category" | "assetCostGtq" | "residualValueGtq" | "annualRatePercent" | "hoursPerYear", { message?: string }>> | undefined
    const depreciationError = (field: "category" | "assetCostGtq" | "residualValueGtq" | "annualRatePercent" | "hoursPerYear") => {
        const message = depreciationErrors?.[field]?.message
        return message ? t(message.startsWith("laborTemplate.") ? message : "laborTemplate.invalidValue") : undefined
    }
    const power = energy?.powerKw
    const rate = energy?.energyRateGtqPerKwh
    const energyHourly = typeof power === "number" && typeof rate === "number" && Number.isFinite(power) && Number.isFinite(rate) ? power * rate : null
    const depreciation = depreciationHourly(depreciationValue)
    const fiscalMax = DEPRECIATION_CATEGORIES.find(item => item.code === depreciationValue?.category)?.maxAnnualRatePercent
    const depreciationRate = depreciationValue?.annualRatePercent
    const aboveFiscalMax = fiscalMax != null && typeof depreciationRate === "number" && depreciationRate > fiscalMax
    const chooseCategory = (category: string) => {
        form.setValue("depreciation.category", category, { shouldDirty: true })
        const max = DEPRECIATION_CATEGORIES.find(item => item.code === category)?.maxAnnualRatePercent
        // Propone el tope fiscal solo si la tasa está vacía; contabilidad puede cambiarla.
        if (max != null && typeof form.getValues("depreciation.annualRatePercent") !== "number") form.setValue("depreciation.annualRatePercent", max, { shouldDirty: true })
    }
    return <>
        <section className="rounded-xl border border-line bg-surface p-4 sm:p-6" aria-labelledby="template-energy-title">
            <h2 id="template-energy-title" className="text-base font-semibold text-ink-900">{t("laborTemplate.energyTitle")}</h2>
            <p className="mt-1 mb-4 text-sm text-ink-600">{t("laborTemplate.energyHelp")}</p>
            <div className="grid gap-x-5 md:grid-cols-3">
                <FormField label={t("laborTemplate.energyPowerKw")} htmlFor="template-energy-kw" error={fieldError(errors.energy)}><Input id="template-energy-kw" type="number" step="any" min="0" inputMode="decimal" {...form.register("energy.powerKw", { setValueAs: toOptionalNumber })} /></FormField>
                <FormField label={t("laborTemplate.energyRate")} htmlFor="template-energy-rate" error={fieldError(errors.energy)}><Input id="template-energy-rate" type="number" step="any" min="0" inputMode="decimal" {...form.register("energy.energyRateGtqPerKwh", { setValueAs: toOptionalNumber })} /></FormField>
                <div className="mb-5"><p className="mb-2 text-sm font-medium text-ink-900">{t("laborTemplate.energyHourly")}</p>
                    <p role="status" className="flex min-h-control items-center font-semibold tabular-nums text-ink-900">{energyHourly == null ? "—" : formatGtq(energyHourly)}</p></div>
            </div>
        </section>
        <section className="rounded-xl border border-line bg-surface p-4 sm:p-6" aria-labelledby="template-depreciation-title">
            <h2 id="template-depreciation-title" className="text-base font-semibold text-ink-900">{t("laborTemplate.depreciationTitle")}</h2>
            <p className="mt-1 mb-4 text-sm text-ink-600">{t("laborTemplate.depreciationHelp")}</p>
            <div className="grid gap-x-5 md:grid-cols-3">
                <FormField label={t("laborTemplate.depreciationCategory")} htmlFor="template-depreciation-category" error={depreciationError("category")}>
                    <Select id="template-depreciation-category" value={depreciationValue?.category ?? ""} onChange={event => chooseCategory(event.target.value)}>
                        <option value="">{t("laborTemplate.depreciationNone")}</option>
                        {DEPRECIATION_CATEGORIES.map(item => <option key={item.code} value={item.code}>{t(`laborTemplate.depreciationCategories.${item.code}`)} · {t("laborTemplate.depreciationFiscalMax", { value: item.maxAnnualRatePercent })}</option>)}
                    </Select>
                </FormField>
                <FormField label={t("laborTemplate.depreciationAssetCost")} htmlFor="template-depreciation-cost" error={depreciationError("assetCostGtq")}><Input id="template-depreciation-cost" type="number" step="0.01" min="0" inputMode="decimal" {...form.register("depreciation.assetCostGtq", { setValueAs: toOptionalNumber })} /></FormField>
                <FormField label={t("laborTemplate.depreciationResidual")} htmlFor="template-depreciation-residual" error={depreciationError("residualValueGtq")}><Input id="template-depreciation-residual" type="number" step="0.01" min="0" inputMode="decimal" {...form.register("depreciation.residualValueGtq", { setValueAs: toOptionalNumber })} /></FormField>
                <FormField label={t("laborTemplate.depreciationRate")} htmlFor="template-depreciation-rate" error={depreciationError("annualRatePercent")}><Input id="template-depreciation-rate" type="number" step="0.0001" min="0" max="100" inputMode="decimal" {...form.register("depreciation.annualRatePercent", { setValueAs: toOptionalNumber })} /></FormField>
                <FormField label={t("laborTemplate.depreciationHours")} htmlFor="template-depreciation-hours" error={depreciationError("hoursPerYear")}><Input id="template-depreciation-hours" type="number" step="0.01" min="0" max={MAX_HOURS_PER_YEAR} inputMode="decimal" {...form.register("depreciation.hoursPerYear", { setValueAs: toOptionalNumber })} /></FormField>
                <div className="mb-5"><p className="mb-2 text-sm font-medium text-ink-900">{t("laborTemplate.depreciationHourly")}</p>
                    <p role="status" className="flex min-h-control flex-col justify-center font-semibold tabular-nums text-ink-900">{depreciation == null ? "—" : <>{formatGtq(depreciation.hourly, 4)}<span className="text-xs font-normal text-ink-600">{t("laborTemplate.depreciationAnnual", { value: formatGtq(depreciation.annual) })}</span></>}</p></div>
            </div>
            {aboveFiscalMax && <p role="status" className="rounded-lg border border-warning-border bg-warning-bg p-3 text-sm text-warning-fg">{t("laborTemplate.depreciationAboveFiscal", { value: fiscalMax })}</p>}
        </section>
    </>
}
