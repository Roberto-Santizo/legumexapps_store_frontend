import { useState } from "react"
import { useTranslation } from "react-i18next"
import { toExactGrams, WEIGHT_CONVERSION_UNITS, type WeightConversionUnit } from "@/feature/presentation/util/presentationWeight"
import { Button } from "@/shared/component/button.component"
import { Input } from "@/shared/component/input.component"
import { Select } from "@/shared/component/select.component"
import { numberLocale } from "@/shared/format/number"

type PresentationWeightConverterProps = {
    onUse: (grams: number) => void
}

// Convierte el peso que dice el empaque (oz, lb o kg) a los gramos exactos que se guardan (2026-12-28): con la
// libra legal 16 oz son 453.59237 g, no 453.59. "Usar este peso" lo pasa al campo de gramos.
export function PresentationWeightConverter({ onUse }: Readonly<PresentationWeightConverterProps>) {
    const { t, i18n } = useTranslation()
    const [amount, setAmount] = useState("")
    const [unit, setUnit] = useState<WeightConversionUnit>("oz")
    const grams = toExactGrams(amount, unit)
    const unitLabels: Record<WeightConversionUnit, string> = {
        oz: t("presentation.form.weightConverter.units.oz"),
        lb: t("presentation.form.weightConverter.units.lb"),
        kg: t("presentation.form.weightConverter.units.kg"),
    }
    const formattedGrams = grams == null ? "—" : new Intl.NumberFormat(numberLocale(i18n.language), { maximumFractionDigits: 6 }).format(grams)

    return (
        <div className="mt-2 rounded-xl bg-canvas p-3">
            <p className="text-sm font-medium text-ink-900">{t("presentation.form.weightConverter.title")}</p>
            <div className="mt-2 flex flex-wrap items-center gap-2">
                <div className="w-32">
                    <Input
                        aria-label={t("presentation.form.weightConverter.amount")}
                        type="number"
                        min="0"
                        step="any"
                        inputMode="decimal"
                        value={amount}
                        onChange={event => setAmount(event.target.value)}
                    />
                </div>
                <div className="w-44">
                    <Select
                        aria-label={t("presentation.form.weightConverter.unit")}
                        value={unit}
                        onChange={event => setUnit(event.target.value as WeightConversionUnit)}
                    >
                        {WEIGHT_CONVERSION_UNITS.map(option => <option key={option} value={option}>{unitLabels[option]}</option>)}
                    </Select>
                </div>
                <output aria-live="polite" aria-atomic="true" className="text-sm text-ink-900">
                    {t("presentation.form.weightConverter.result", { grams: formattedGrams })}
                </output>
                <Button variant="secondary" disabled={grams == null} onClick={() => { if (grams != null) onUse(grams) }}>
                    {t("presentation.form.weightConverter.use")}
                </Button>
            </div>
        </div>
    )
}
