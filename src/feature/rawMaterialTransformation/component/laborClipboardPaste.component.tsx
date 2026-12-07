import { useId, useState } from "react"
import { useTranslation } from "react-i18next"
import { Textarea } from "@/shared/component/textarea.component"
import { Button } from "@/shared/component/button.component"
import { numberLocale } from "@/shared/format/number"
import type { PasteReport } from "../util/laborClipboard"

export function LaborClipboardPaste({ template = false, onApply }: Readonly<{ template?: boolean; onApply: (text: string) => PasteReport | null | Promise<PasteReport | null> }>) {
    const { t, i18n } = useTranslation()
    const id = useId()
    const [text, setText] = useState("")
    const [applying, setApplying] = useState(false)
    const [report, setReport] = useState<PasteReport>()
    const number = (value: number) => value.toLocaleString(numberLocale(i18n.language))
    return <section className="min-w-0 space-y-3 rounded-control border border-line bg-canvas p-4">
        <label htmlFor={id} className="block text-sm font-medium text-ink-900">{t(template ? "laborClipboard.templateTitle" : "laborClipboard.lineTitle")}</label>
        <p className="text-xs text-ink-600">{t(template ? "laborClipboard.templateHelp" : "laborClipboard.lineHelp")}</p>
        <Textarea id={id} disabled={applying} preserveCase value={text} onChange={event => setText(event.target.value)} />
        <Button variant="secondary" disabled={!text.trim() || applying} onClick={async () => {
            setApplying(true)
            try { const result = await onApply(text); if (result) setReport(result) } finally { setApplying(false) }
        }}>{t("laborClipboard.apply")}</Button>
        {report && <div role="status" className="space-y-2 break-words text-sm text-ink-900">
            <p>{t("laborClipboard.result", { added: number(report.added), updated: number(report.updated) })}</p>
            {!!report.issues.length && <ul className="max-h-48 overflow-auto">{report.issues.map((issue, index) => <li key={`${issue.row}-${index}`}>{t("laborClipboard.issue", { row: number(issue.row), reason: t(`laborClipboard.reasons.${issue.reason}`) })}</li>)}</ul>}
        </div>}
    </section>
}
