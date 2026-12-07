import { useId, useState } from "react"
import { useTranslation } from "react-i18next"
import type { LineCapacityFormValues, OperationConfigurationValues } from "@/feature/rawMaterialTransformation/schema/transformationOperation.schema"
import { capacityFromManHours, manHourCostCheck } from "@/feature/rawMaterialTransformation/util/hourEquivalence"
import { Button } from "@/shared/component/button.component"
import { Input } from "@/shared/component/input.component"
import { toOptionalNumber } from "@/shared/form/toOptionalNumber"
import { numberLocale } from "@/shared/format/number"

export type ManHoursContext = {
    targetState?: OperationConfigurationValues["targetState"]
    recoveryPercentage?: number
    conversionPercentage?: number
    hourlyCostGtq?: number
}
type Props = ManHoursContext & { inputState: LineCapacityFormValues["inputState"]; onUse: (capacityLbPerHour: number) => void }

// La hoja técnica expresa la mano de obra en HH por cada N libras terminadas; aquí se convierte al rendimiento (lb/h)
// medido en el estado elegido, mostrando a la par el costo por libra de las dos fórmulas para comprobar que coinciden.
export function ManHoursHelper({ inputState, targetState, recoveryPercentage, conversionPercentage, hourlyCostGtq, onUse }: Readonly<Props>) {
    const { t, i18n } = useTranslation()
    const id = useId()
    const [manHours, setManHours] = useState<number | undefined>()
    const [finishedPounds, setFinishedPounds] = useState<number | undefined>()
    const result = capacityFromManHours({ manHours, finishedPounds, inputState, targetState, recoveryPercentage, conversionPercentage })
    const number = (value: number, digits: number) => value.toLocaleString(numberLocale(i18n.language), { maximumFractionDigits: digits })
    const check = result && typeof hourlyCostGtq === "number" && manHours && finishedPounds
        ? manHourCostCheck(hourlyCostGtq, manHours, finishedPounds, result.capacityLbPerHour, result.percentage) : null
    return <details className="rounded-control border border-line bg-canvas p-3 text-sm">
        <summary className="cursor-pointer py-1 font-medium text-ink-900">{t("lineCapacity.manHours.title")}</summary>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <label htmlFor={`${id}-hh`} className="text-xs text-ink-600">{t("lineCapacity.manHours.manHours")}
                <Input id={`${id}-hh`} type="number" step="any" min="0" inputMode="decimal" value={manHours ?? ""} onChange={event => setManHours(toOptionalNumber(event.target.value))} /></label>
            <label htmlFor={`${id}-lb`} className="text-xs text-ink-600">{t("lineCapacity.manHours.finishedPounds")}
                <Input id={`${id}-lb`} type="number" step="any" min="0" inputMode="decimal" value={finishedPounds ?? ""} onChange={event => setFinishedPounds(toOptionalNumber(event.target.value))} /></label>
        </div>
        {result ? <div className="mt-3 space-y-1 text-ink-900">
            <p>{t("lineCapacity.manHours.result", { manHours: number(manHours ?? 0, 6), pounds: number(finishedPounds ?? 0, 4), finished: number(result.finishedPoundsPerHour, 2),
                capacity: number(result.capacityLbPerHour, 4), state: t(`transformationOperation.states.${inputState}`), percentage: number(result.percentage, 4) })}</p>
            {check && <p className="text-xs text-ink-600">{t("lineCapacity.manHours.check", { sheet: number(check.sheetGtqPerPound, 6), system: number(check.systemGtqPerPound, 6) })}</p>}
            <Button type="button" variant="secondary" onClick={() => onUse(result.capacityLbPerHour)}>{t("lineCapacity.manHours.use")}</Button>
        </div> : <p className="mt-2 text-xs text-ink-600">{t(inputState !== "raw_material" && targetState && inputState !== targetState && conversionPercentage === undefined
            ? "lineCapacity.manHours.needConversion" : "lineCapacity.manHours.help")}</p>}
    </details>
}
