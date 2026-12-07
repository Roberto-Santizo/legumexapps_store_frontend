import { Check, Minus } from "lucide-react"
import type { ReactNode } from "react"
import { useTranslation } from "react-i18next"
import type { ProductSetup, ProductSetupStep } from "@/feature/product/schema/productSetup.schema"

type StepState = Pick<ProductSetup["steps"][number], "key" | "status">

type ProductSetupStepperProps = {
    steps: StepState[]
    current: ProductSetupStep
    // Sin onSelect (pantalla de crear) los pasos se muestran pero todavía no se pueden abrir.
    onSelect?: (step: ProductSetupStep) => void
    children: ReactNode
}

function Marker({ status, number, isCurrent }: Readonly<{ status: StepState["status"]; number: number; isCurrent: boolean }>) {
    const base = "relative z-10 flex size-8 shrink-0 items-center justify-center rounded-full text-sm font-semibold transition-colors"
    if (isCurrent) return <span className={`${base} bg-focus text-white ring-4 ring-focus/20`}>{number}</span>
    if (status === "done") return <span className={`${base} bg-brand-700 text-white`}><Check size={16} aria-hidden="true" /></span>
    if (status === "not_applicable") return <span className={`${base} border border-dashed border-line bg-surface text-ink-600`}><Minus size={14} aria-hidden="true" /></span>
    return <span className={`${base} border border-line bg-surface text-ink-600`}>{number}</span>
}

function statusClass(status: StepState["status"]) {
    if (status === "done") return "text-brand-700"
    if (status === "pending") return "text-warning-fg"
    return "text-ink-600"
}

// Asistente por pantalla: en escritorio, columna de pasos a la izquierda (unidos por una línea) y el paso
// actual a la derecha; en móvil, "Paso N de 7" con una barra de avance arriba del contenido.
export function ProductSetupStepper({ steps, current, onSelect, children }: Readonly<ProductSetupStepperProps>) {
    const { t } = useTranslation()
    const currentIndex = Math.max(0, steps.findIndex(step => step.key === current))

    return (
        <div className="lg:grid lg:grid-cols-[15rem_minmax(0,1fr)] lg:items-start lg:gap-8">
            {/* Móvil y tableta: encabezado compacto con barra de avance. */}
            <div className="mb-5 lg:hidden">
                <p className="text-sm text-ink-600">{t("productSetup.progress", { number: currentIndex + 1, total: steps.length })}</p>
                <p className="text-lg font-semibold text-ink-900">{t(`productSetup.steps.${current}`)}</p>
                <div className="mt-3 flex gap-1.5" aria-hidden="true">
                    {steps.map((step, index) => (
                        <span key={step.key} className={`h-1.5 flex-1 rounded-full ${index === currentIndex ? "bg-focus" : step.status === "done" ? "bg-brand-700" : step.status === "not_applicable" ? "bg-line/50" : "bg-line"}`} />
                    ))}
                </div>
            </div>

            {/* Escritorio: lista vertical de pasos. */}
            <nav aria-label={t("productSetup.stepsLabel")} className="hidden lg:sticky lg:top-24 lg:block">
                <ol>
                    {steps.map((step, index) => {
                        const isCurrent = index === currentIndex
                        const isLast = index === steps.length - 1
                        const content = <>
                            <Marker status={step.status} number={index + 1} isCurrent={isCurrent} />
                            <span className="min-w-0 pt-0.5 text-left">
                                <span className={`block text-sm leading-5 ${isCurrent ? "font-semibold text-ink-900" : "font-medium text-ink-900"}`}>{t(`productSetup.steps.${step.key}`)}</span>
                                <span className={`block text-xs ${isCurrent ? "text-focus" : statusClass(step.status)}`}>{isCurrent ? t("productSetup.status.current") : t(`productSetup.status.${step.status}`)}</span>
                            </span>
                        </>
                        const rowClass = `flex w-full items-start gap-3 rounded-action px-2 py-2 ${isCurrent ? "bg-canvas" : ""}`
                        return (
                            <li key={step.key} className="relative pb-3">
                                {!isLast && <span aria-hidden="true" className={`absolute top-10 bottom-0 left-[1.45rem] w-px ${step.status === "done" ? "bg-brand-700" : "bg-line"}`} />}
                                {onSelect
                                    ? <button type="button" id={`setup-step-${step.key}`} aria-current={isCurrent ? "step" : undefined}
                                        className={`${rowClass} transition-colors hover:bg-canvas focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus`}
                                        onClick={() => onSelect(step.key)}>{content}</button>
                                    : <div aria-current={isCurrent ? "step" : undefined} className={rowClass}>{content}</div>}
                            </li>
                        )
                    })}
                </ol>
            </nav>

            <div className="min-w-0">{children}</div>
        </div>
    )
}
