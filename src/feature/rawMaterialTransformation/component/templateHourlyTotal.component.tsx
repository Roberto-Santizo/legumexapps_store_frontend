import { useTranslation } from "react-i18next"
import type { LaborTemplateValues } from "@/feature/rawMaterialTransformation/schema/laborTemplate.schema"
import { formatGtq } from "@/feature/rawMaterialTransformation/util/laborTemplateForm"
import { depreciationHourly } from "@/feature/rawMaterialTransformation/util/templateEquipment"

type Props = { laborHourlyGtq: number; energy: LaborTemplateValues["energy"]; depreciation: LaborTemplateValues["depreciation"]; compact?: boolean; pending?: boolean }

// Costo por hora completo de la plantilla: lo que realmente se cobra por hora en cada etapa (un Equipo como el
// túnel tiene 0 de mano de obra y todo su costo en energía/depreciación).
export function TemplateHourlyTotal({ laborHourlyGtq, energy, depreciation, compact = false, pending = false }: Readonly<Props>) {
    const { t } = useTranslation()
    const kw = energy?.powerKw, rate = energy?.energyRateGtqPerKwh
    const energyHourly = typeof kw === "number" && typeof rate === "number" && Number.isFinite(kw) && Number.isFinite(rate) ? kw * rate : 0
    const depreciationValue = depreciationHourly(depreciation)?.hourly ?? 0
    const total = laborHourlyGtq + energyHourly + depreciationValue
    if (compact) return <p className="m-0 min-w-0 break-words text-sm leading-snug tabular-nums text-ink-900">
        {pending ? t("rawMaterialTransformation.calculatingCost") : <><strong>{formatGtq(total, 2)} / {t("laborTemplate.hour")}</strong> · {t("laborTemplate.compactHourlySum", { labor: formatGtq(laborHourlyGtq, 2), energy: formatGtq(energyHourly, 2), depreciation: formatGtq(depreciationValue, 2) })}</>}
    </p>
    return <section className="rounded-xl border border-line bg-brand-50 p-4 text-ink-900 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-semibold">{t("laborTemplate.fullHourlyTitle")}</h2>
            <strong className="text-2xl tabular-nums">{formatGtq(total, 2)} / {t("laborTemplate.hour")}</strong>
        </div>
        <p className="mt-2 break-words text-sm tabular-nums">{t("laborTemplate.fullHourlySum", { labor: formatGtq(laborHourlyGtq, 2), energy: formatGtq(energyHourly, 2), depreciation: formatGtq(depreciationValue, 2), total: formatGtq(total, 2) })}</p>
    </section>
}
