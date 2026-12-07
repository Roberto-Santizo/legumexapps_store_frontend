import type { ReactNode } from "react"
import { useState } from "react"
import { Check, ArrowLeft, ArrowRight, Package, LoaderCircle } from "lucide-react"
import { useTranslation } from "react-i18next"
import { Button } from "@/shared/component/button.component"

type AccentTone = "green" | "sky" | "coral"
const ACCENT_TILE: Record<AccentTone, string> = {
    green: "bg-linear-to-br from-customize-mint via-surface to-accent-coral-bg text-brand-700 ring-1 ring-line dark:text-brand-500",
    sky: "bg-linear-to-br from-customize-mint via-surface to-accent-sky-bg text-brand-700 ring-1 ring-line dark:text-brand-500",
    coral: "bg-linear-to-br from-customize-mint via-surface to-accent-coral-bg text-brand-700 ring-1 ring-line dark:text-brand-500",
}
type SelectionOption = { value: number | string; text: string; subtitle?: string; icon?: ReactNode; imageUrl?: string | null; disabled?: boolean; tone?: AccentTone }
function SelectionMedia({ option }: Readonly<{ option: SelectionOption }>) {
    const [failedSrc, setFailedSrc] = useState<string | null>(null)
    if (option.imageUrl && failedSrc !== option.imageUrl) return <span className="-mx-5 -mt-5 mb-4 block h-40 overflow-hidden rounded-t-2xl bg-canvas sm:h-48">
        <img src={option.imageUrl} alt="" loading="lazy" className="h-full w-full object-cover transition-transform duration-300 group-enabled:group-hover:scale-105" onError={() => setFailedSrc(option.imageUrl ?? null)} />
    </span>
    return <span className={`mb-5 flex size-11 items-center justify-center rounded-xl transition-colors duration-200 ${ACCENT_TILE[option.tone ?? "green"]}`}>{option.icon ?? <Package size={22} aria-hidden="true" />}</span>
}
export function CatalogQuoteSelectionCards({ options, value, onChange }: Readonly<{ options: SelectionOption[]; value: number | string | null | undefined; onChange: (value: number | string) => void }>) {
    return <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {options.map(option => <button key={option.value} type="button" disabled={option.disabled} aria-pressed={value === option.value} onClick={() => onChange(option.value)}
            className={`group relative min-w-0 rounded-2xl border p-5 text-left shadow-panel transition duration-200 enabled:hover:-translate-y-0.5 enabled:hover:border-brand-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 ${value === option.value ? "border-brand-300 bg-customize-mint" : "border-line bg-surface"}`}>
            <SelectionMedia option={option} />
            {value === option.value && <span className="absolute right-4 top-4 z-10 flex size-6 items-center justify-center rounded-full bg-brand-700 text-white"><Check size={15} aria-hidden="true" /></span>}
            <span className="block break-words text-base font-semibold text-ink-900">{option.text}</span>
            {option.subtitle && <span className="mt-2 block text-sm leading-relaxed text-ink-600">{option.subtitle}</span>}
        </button>)}
    </div>
}

export function CatalogQuoteNavigation({ onBack, onNext, disabled, pending, submit, backOnly, pendingLabel }: Readonly<{ onBack?: () => void; onNext?: () => void; disabled?: boolean; pending?: boolean; pendingLabel?: string; submit?: boolean; backOnly?: boolean }>) {
    const { t } = useTranslation()
    return <div className="mt-8 flex flex-col items-stretch justify-between gap-3 border-t border-line pt-5 sm:flex-row sm:items-center">
        {onBack ? <Button variant="secondary" onClick={onBack}><ArrowLeft size={16} aria-hidden="true" />{t("catalogQuote.ui.previous")}</Button> : <span />}
        {!backOnly && <Button type={submit ? "submit" : "button"} disabled={disabled || pending} onClick={onNext} aria-busy={pending}>{pending ? pendingLabel ?? t("common.loading") : t("catalogQuote.continue")}{pending ? <LoaderCircle size={16} className="animate-spin motion-reduce:animate-none" aria-hidden="true" /> : <ArrowRight size={16} aria-hidden="true" />}</Button>}
    </div>
}

const SECTION_TONE = {
    mint: "from-brand-500 to-brand-300",
    sky: "from-accent-sky to-brand-300",
    coral: "from-accent-coral to-brand-300",
} as const
export type SectionTone = keyof typeof SECTION_TONE
export function CatalogQuoteSection({ title, children, tone = "mint" }: Readonly<{ title: string; children: ReactNode; tone?: SectionTone }>) {
    return <section className="min-w-0 rounded-2xl border border-line bg-surface p-5 shadow-panel sm:p-6"><h3 className="mb-4 flex items-center gap-2.5 text-base font-semibold text-ink-900"><span aria-hidden="true" className={`h-5 w-1 shrink-0 rounded-full bg-linear-to-b ${SECTION_TONE[tone]}`} />{title}</h3>{children}</section>
}
