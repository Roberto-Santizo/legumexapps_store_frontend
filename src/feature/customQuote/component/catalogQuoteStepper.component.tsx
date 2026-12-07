import { useEffect, useRef } from "react"
import { Check } from "lucide-react"
import { useTranslation } from "react-i18next"
import { catalogSteps, type CatalogStep } from "../constant/catalogQuoteSteps"

function stepCircleClasses(index: number, current: number): string {
    if (index < current) return "bg-brand-700 text-white"
    if (index === current) return "bg-surface text-brand-700 ring-2 ring-brand-500 shadow-[0_0_0_6px_var(--color-customize-mint)] dark:text-brand-500"
    return "bg-canvas text-ink-600 ring-1 ring-line"
}

export function CatalogQuoteStepper({ step }: Readonly<{ step: CatalogStep }>) {
    const { t } = useTranslation()
    const current = catalogSteps.indexOf(step)
    const listRef = useRef<HTMLOListElement>(null)
    useEffect(() => {
        const list = listRef.current
        const active = list?.children[current] as HTMLElement | undefined
        if (list && active) list.scrollLeft += active.getBoundingClientRect().left - list.getBoundingClientRect().left - (list.clientWidth - active.clientWidth) / 2
    }, [current])
    return <nav aria-label={t("catalogQuote.ui.progress")} className="mb-8 border-b border-line pb-6">
        <p className="mb-3 text-sm font-medium text-brand-700 dark:text-brand-500 md:hidden">{t("catalogQuote.ui.stepCount", { current: current + 1, total: catalogSteps.length })} · {t(`catalogQuote.ui.stepper.${step}`)}</p>
        <ol ref={listRef} className="flex overflow-x-auto pb-2">
            {catalogSteps.map((item, index) => <li key={item} aria-current={item === step ? "step" : undefined} className="relative flex min-w-24 flex-1 flex-col items-center gap-2 text-center text-xs md:min-w-0">
                {index > 0 && <span aria-hidden="true" className={`absolute right-1/2 top-4 h-0.5 w-full ${index <= current ? "bg-brand-700" : "bg-line"}`} />}
                <span className={`relative z-10 flex size-8 items-center justify-center rounded-full font-semibold transition-all duration-200 ${stepCircleClasses(index, current)}`}>
                    {index < current ? <Check size={16} aria-label={t("catalogQuote.ui.completed")} /> : index + 1}
                </span>
                <span className={index === current ? "rounded-full bg-customize-mint px-2 font-semibold text-brand-700 dark:text-brand-500" : "text-ink-600"}>{t(`catalogQuote.ui.stepper.${item}`)}</span>
            </li>)}
        </ol>
    </nav>
}
