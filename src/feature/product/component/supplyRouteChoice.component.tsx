import { Factory, Warehouse } from "lucide-react"
import { useTranslation } from "react-i18next"
import { FULFILLMENT_ROUTES } from "@/feature/product/constant/fulfillmentRoute.constant"
import type { FulfillmentRoute } from "@/feature/product/constant/fulfillmentRoute.constant"

type SupplyRouteChoiceProps = {
    value: FulfillmentRoute | null | undefined
    onChange: (value: FulfillmentRoute) => void
    hasError?: boolean
    disabled?: boolean
}

// Primera pregunta del recorrido: ¿cómo se obtiene el producto? Decide qué pasos aplican (el reempaque solo
// desde bodega) y el valor inicial de la forma de surtido de sus SKU.
export function SupplyRouteChoice({ value, onChange, hasError, disabled }: Readonly<SupplyRouteChoiceProps>) {
    const { t } = useTranslation()
    return (
        <fieldset className="mb-8">
            <legend className="mb-1 font-semibold text-ink-900">{t("productSetup.supplyRoute.question")} <span className="text-danger">*</span></legend>
            <p className="mb-3 text-sm text-ink-600">{t("productSetup.supplyRoute.hint")}</p>
            <div className="grid gap-3 sm:grid-cols-2">
                {FULFILLMENT_ROUTES.map(route => {
                    const selected = value === route
                    const Icon = route === "direct" ? Factory : Warehouse
                    return (
                        <label key={route} className={`flex h-full cursor-pointer gap-3 rounded-action border p-4 transition-colors ${selected ? "border-focus bg-canvas shadow-panel" : hasError ? "border-danger-border bg-surface" : "border-line bg-surface hover:border-focus"} ${disabled ? "cursor-not-allowed opacity-70" : ""}`}>
                            <input type="radio" name="supplyRoute" value={route} checked={selected} disabled={disabled} onChange={() => onChange(route)} className="mt-1 size-4 accent-brand-700" />
                            <span>
                                <span className="flex items-center gap-2 font-semibold text-ink-900"><Icon size={18} aria-hidden="true" />{t(`productSetup.supplyRoute.options.${route}.title`)}</span>
                                <span className="mt-1 block text-sm text-ink-600">{t(`productSetup.supplyRoute.options.${route}.description`)}</span>
                            </span>
                        </label>
                    )
                })}
            </div>
            {hasError && <p role="alert" className="mt-2 text-sm text-danger">{t("productSetup.supplyRouteRequired")}</p>}
        </fieldset>
    )
}
