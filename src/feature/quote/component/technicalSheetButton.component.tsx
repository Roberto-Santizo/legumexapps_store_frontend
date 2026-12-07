import { useState } from "react"
import { FileSpreadsheet } from "lucide-react"
import { useMutation } from "@tanstack/react-query"
import { useTranslation } from "react-i18next"
import type { CalculateQuoteInput } from "@/feature/quote/schema/quote.schema"
import { usePermission } from "@/shared/auth/usePermission"
import { Button } from "@/shared/component/button.component"
import { Modal } from "@/shared/component/modal.component"
import { downloadBlob } from "@/shared/utils/downloadBlob"
import { showErrorToast } from "@/shared/i18n/showErrorToast"
import { downloadTechnicalSheetAPI } from "@/feature/quote/api/technicalSheet.api"

export type TechnicalSheetLine = { key: string; label: string; detail: string; input: CalculateQuoteInput }

// "Descargar hoja técnica de costos" junto al PDF del cotizador interno. Costos internos de la empresa: solo se
// muestra con el permiso quotes:technicalSheet (administración y gerencia); el backend lo exige igual.
// Un producto en el pedido → descarga directa; varios → se elige cuál.
export function TechnicalSheetButton({ lines }: Readonly<{ lines: TechnicalSheetLine[] }>) {
    const { t } = useTranslation()
    const { hasPermission } = usePermission()
    const [choosing, setChoosing] = useState(false)
    const download = useMutation({
        mutationFn: (input: CalculateQuoteInput) => downloadTechnicalSheetAPI(input),
        onSuccess: ({ blob, fileName }) => { downloadBlob(blob, fileName); setChoosing(false) },
        onError: error => showErrorToast(error),
    })
    if (!hasPermission("quotes:technicalSheet") || !lines.length) return null

    return <>
        <Button type="button" variant="secondary" id="technical-sheet-download" disabled={download.isPending} aria-busy={download.isPending}
            onClick={() => lines.length === 1 ? download.mutate(lines[0].input) : setChoosing(true)}>
            <FileSpreadsheet size={16} aria-hidden="true" />
            {t(download.isPending ? "technicalSheet.pending" : "technicalSheet.button")}
        </Button>
        {choosing && <Modal title={t("technicalSheet.chooseTitle")} onClose={() => setChoosing(false)}>
            <p className="mb-4 text-sm text-ink-600">{t("technicalSheet.chooseHint")}</p>
            <ul className="space-y-2">
                {lines.map(line => <li key={line.key}>
                    <button type="button" disabled={download.isPending} onClick={() => download.mutate(line.input)}
                        className="flex w-full items-center justify-between gap-3 rounded-action border border-line bg-surface p-3 text-left transition-colors hover:border-focus focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus disabled:opacity-60">
                        <span className="min-w-0">
                            <span className="block font-medium text-ink-900">{line.label}</span>
                            <span className="block text-sm text-ink-600">{line.detail}</span>
                        </span>
                        <FileSpreadsheet size={18} aria-hidden="true" className="shrink-0 text-focus" />
                    </button>
                </li>)}
            </ul>
        </Modal>}
    </>
}
