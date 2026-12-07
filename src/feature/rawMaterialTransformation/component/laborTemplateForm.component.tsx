import { MissingFieldsNotice } from "@/shared/component/missingFieldsNotice.component"
import { toExactNumberOrNaN } from "@/shared/form/parseExactNumber"
import { useUnsavedChangesWarning } from "@/shared/hook/useUnsavedChangesWarning"
import { useEffect } from "react"
import { useForm, useWatch } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { useTranslation } from "react-i18next"
import { Link } from "react-router-dom"
import { laborTemplateFormSchema } from "@/feature/rawMaterialTransformation/schema/laborTemplate.schema"
import type { LaborLine, LaborTemplateValues } from "@/feature/rawMaterialTransformation/schema/laborTemplate.schema"
import { useLaborTemplatePreview } from "@/feature/rawMaterialTransformation/hook/useLaborTemplatePreview"
import { useLaborCalendar } from "@/feature/rawMaterialTransformation/hook/useLaborCalendar"
import { LaborPositionsTable } from "@/feature/rawMaterialTransformation/component/laborPositionsTable.component"
import { LaborBenefitsTable } from "@/feature/rawMaterialTransformation/component/laborBenefitsTable.component"
import { LaborCalculationSummary } from "@/feature/rawMaterialTransformation/component/laborCalculationSummary.component"
import { Button } from "@/shared/component/button.component"
import { FormField } from "@/shared/component/formField.component"
import { Input } from "@/shared/component/input.component"
import { Select } from "@/shared/component/select.component"
import { Checkbox } from "@/shared/component/checkbox.component"
import { buttonClassName } from "@/shared/utils/buttonClassName"
import { businessIsoDate } from "@/shared/format/businessDate"
import { TemplateHourlyTotal } from "@/feature/rawMaterialTransformation/component/templateHourlyTotal.component"

import { LaborTemplateEquipmentFields } from "./laborTemplateEquipmentFields.component"
import { initialDepreciation } from "../util/templateEquipment"
import type { TemplateResourceType } from "@/feature/rawMaterialTransformation/constant/depreciation.constant"

type Props = { initialValues: LaborTemplateValues; lines: LaborLine[]; onSubmit: (values: LaborTemplateValues) => void | Promise<unknown>; isSubmitting: boolean
    usage?: { routeCount: number; capacityCount: number } }

export function LaborTemplateForm({ initialValues, lines, onSubmit, isSubmitting, usage }: Readonly<Props>) {
    const { t } = useTranslation()
    const calendar = useLaborCalendar()
    const form = useForm<LaborTemplateValues>({ defaultValues: {
        ...initialValues, calendarMode: initialValues.calendarMode ?? "current_year",
        resourceType: initialValues.resourceType ?? "labor", depreciation: initialDepreciation(initialValues.depreciation),
        daysPerYear: initialValues.calendarMode === "excel_reference" ? initialValues.daysPerYear : calendar.daysPerYear,
    }, resolver: zodResolver(laborTemplateFormSchema) })
    const values = useWatch({ control: form.control })
    const isReference = values.calendarMode === "excel_reference"
    // Equipo y Recurso Energético no tienen puestos; Recurso Energético tampoco trabaja por turno.
    const isEnergy = values.resourceType === "energy"
    const isEquipment = values.resourceType === "equipment" || isEnergy
    useEffect(() => {
        if (!isReference && form.getValues("daysPerYear") !== calendar.daysPerYear) {
            form.setValue("daysPerYear", calendar.daysPerYear, { shouldValidate: true })
        }
    }, [calendar.daysPerYear, isReference, form])
    const preview = useLaborTemplatePreview(values, isReference ? null : calendar.calendarYear)
    // Línea del catálogo solo si la plantilla viene de la carga masiva o de Líneas; el formulario pide únicamente el turno.
    const selectedLine = lines.find(line => line.code === values.lineCode)
    const errors = form.formState.errors
    useUnsavedChangesWarning(form.formState.isDirty && !isSubmitting && !form.formState.isSubmitting && !form.formState.isSubmitSuccessful)
    const reasons = isEquipment ? [] : [
        !preview.result ? t("laborTemplate.missingPayroll") : "",
        preview.isCalculating ? t("laborTemplate.waitForCalculation") : "",
        preview.hasError ? t("laborTemplate.previewFailed") : "",
    ].filter(Boolean)
    const fieldError = (invalid: unknown) => invalid ? t("laborTemplate.invalidValue") : undefined
    const renamed = !!usage && (values.code !== initialValues.code || values.displayName !== initialValues.displayName) && usage.routeCount + usage.capacityCount > 0
    const changeResourceType = (next: TemplateResourceType) => {
        form.setValue("resourceType", next, { shouldDirty: true })
        // Un equipo no lleva puestos; al volver a Recurso Humano se cargan desde la línea.
        if (next !== "labor") form.setValue("positions", [], { shouldDirty: true, shouldValidate: form.formState.isSubmitted })
    }
    const showMissingFields = (form.formState.isSubmitted && (Object.keys(errors).length > 0 || reasons.length > 0)) || (form.formState.isDirty && reasons.length > 0)
    const submit = form.handleSubmit(onSubmit)
    return <form onSubmit={event => { void submit(event).catch(() => {}) }} noValidate className="space-y-6">
        {/* Total Q/h fijo al desplazarse; oculto mientras no hay nada que calcular (antes mostraba una barra vacía con "—"). */}
        {(isEquipment || preview.isCalculating || (preview.result && !preview.hasError)) && <div role="status" className="sticky top-[var(--admin-header-height,77px)] z-20 min-w-0 rounded-control border border-line bg-surface px-3 py-2 shadow-panel">
            <TemplateHourlyTotal compact pending={!isEquipment && preview.isCalculating} laborHourlyGtq={isEquipment ? 0 : preview.result?.total.hourlyGtq ?? 0} energy={values.energy as LaborTemplateValues["energy"]} depreciation={values.depreciation as LaborTemplateValues["depreciation"]} />
        </div>}
        <section className="rounded-xl border border-line bg-surface p-4 sm:p-6">
            <div className="grid gap-x-5 md:grid-cols-2">
                <FormField label={t("laborTemplate.code")} htmlFor="template-code" required error={fieldError(errors.code)}><Input id="template-code" {...form.register("code")} /></FormField>
                <FormField label={t("laborTemplate.name")} htmlFor="template-name" required error={fieldError(errors.displayName)}><Input id="template-name" {...form.register("displayName")} /></FormField>
                <FormField label={t("laborTemplate.resourceType")} htmlFor="template-resource-type" required>
                    <Select id="template-resource-type" value={values.resourceType ?? "labor"} onChange={event => changeResourceType(event.target.value as TemplateResourceType)}>
                        <option value="labor">{t("laborTemplate.resourceTypes.labor")}</option>
                        <option value="equipment">{t("laborTemplate.resourceTypes.equipment")}</option>
                        <option value="energy">{t("laborTemplate.resourceTypes.energy")}</option>
                    </Select>
                </FormField>
                <p className="mb-5 self-center text-xs text-ink-600">{t(isEnergy ? "laborTemplate.resourceTypeHelpEnergy" : isEquipment ? "laborTemplate.resourceTypeHelpEquipment" : "laborTemplate.resourceTypeHelpLabor")}</p>
                {!isEnergy && <><FormField label={t("laborTemplate.shift")} htmlFor="template-shift" required error={fieldError(errors.shift)}>
                    <Select id="template-shift" {...form.register("shift")}><option value="AM">AM</option><option value="PM">PM</option></Select>
                </FormField>
                <p className="mb-5 self-center text-xs text-ink-600">{t("laborTemplate.shiftHelp")}</p></>}
                {!isEquipment && <><div className="mb-5">
                    <p className="mb-2 text-sm font-medium text-ink-900">{t("laborTemplate.daysPerYear")}</p>
                    <p id="template-days" role="status" className="font-semibold text-ink-900">{isReference ? t("laborTemplate.excelReferenceDays", { days: values.daysPerYear }) : t("laborTemplate.currentYearDays", { year: calendar.calendarYear, days: calendar.daysPerYear })}</p>
                    <p className="mt-2 text-xs text-ink-600">{t("laborTemplate.calendarHelp")}</p>
                    {isReference && <Button variant="secondary" className="mt-3" onClick={() => form.setValue("calendarMode", "current_year", { shouldDirty: true })}>{t("laborTemplate.useCurrentYear")}</Button>}
                </div>
                <FormField label={t("laborTemplate.weeklyHours")} htmlFor="template-hours" required error={fieldError(errors.weeklyHours)}><Input id="template-hours" type="number" step="0.0001" min="0.0001" max="168" {...form.register("weeklyHours", { setValueAs: toExactNumberOrNaN })} /></FormField></>}
                <FormField label={t("laborTemplate.effectiveFrom")} htmlFor="template-effective" required error={fieldError(errors.effectiveFrom)}><Input id="template-effective" type="date" max={businessIsoDate()} {...form.register("effectiveFrom")} /></FormField>
                <Checkbox label={t("laborTemplate.active")} {...form.register("isActive")} />
            </div>
            {renamed && <p role="alert" className="mt-3 rounded-control border border-warning-border bg-warning-bg p-3 text-sm text-ink-900">{t("laborTemplate.renameWarning", { routes: usage.routeCount, capacities: usage.capacityCount })}</p>}
            {!isEquipment && selectedLine?.code === "1LNDTA" && <p className="mt-3 text-sm text-ink-600">{t("laborTemplate.exampleDifference")}</p>}
        </section>
        {!isEquipment && <LaborPositionsTable form={form} result={preview.result} lineName={selectedLine?.displayName ?? ""} />}
        {!isEquipment && <LaborBenefitsTable form={form} />}
        <LaborTemplateEquipmentFields form={form} />
        <TemplateHourlyTotal laborHourlyGtq={isEquipment ? 0 : preview.result?.total.hourlyGtq ?? 0} energy={values.energy as LaborTemplateValues["energy"]} depreciation={values.depreciation as LaborTemplateValues["depreciation"]} />
        {!showMissingFields && (errors.positions || errors.benefits || form.formState.isSubmitted && Object.keys(errors).length > 0) && <p role="alert" className="text-sm text-danger">{t("laborTemplate.validationHelp")}</p>}
        {!isEquipment && !preview.isComplete && <p className="text-sm text-ink-600">{t("laborTemplate.completeCalculation")}</p>}
        {!isEquipment && preview.hasError && <p role="alert" className="text-sm text-danger">{t("laborTemplate.previewError")}</p>}
        {!isEquipment && <LaborCalculationSummary result={preview.result} daysPerYear={values.daysPerYear ?? Number.NaN} weeklyHours={values.weeklyHours ?? Number.NaN} isCalculating={preview.isCalculating} />}
        <FormField label={t("laborTemplate.changeReason")} htmlFor="template-reason" required error={fieldError(errors.changeReason)}><Input id="template-reason" {...form.register("changeReason")} /></FormField>
        <p className="text-xs text-ink-600">{t("laborTemplate.effectiveHelp")}</p>
        <MissingFieldsNotice errors={errors} labels={Object.fromEntries(["code", "displayName", "resourceType", "shift", "positions", "benefits", "energy", "depreciation", "weeklyHours", "effectiveFrom", "changeReason"].map(key => [key, t(`laborTemplate.${({ displayName: "name" } as Record<string, string>)[key] ?? key}`)]))}
            reasons={reasons} show={showMissingFields} />
        <div className="flex flex-wrap justify-end gap-3 border-t border-line pt-5"><Link to="/admin/labor-templates" className={buttonClassName("secondary")}>{t("common.cancel")}</Link><Button type="submit" disabled={isSubmitting || (!isEquipment && (preview.isCalculating || !preview.result))}>{isSubmitting ? t("laborTemplate.saving") : t("laborTemplate.save")}</Button></div>
    </form>
}
