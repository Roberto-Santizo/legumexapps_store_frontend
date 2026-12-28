import { FileSpreadsheet } from "lucide-react"
import { useMutation } from "@tanstack/react-query"
import { useTranslation } from "react-i18next"
import { usePermission } from "@/shared/auth/usePermission"
import { Button } from "@/shared/component/button.component"
import { downloadBlob } from "@/shared/utils/downloadBlob"
import { showErrorToast } from "@/shared/i18n/showErrorToast"
import { downloadSavedQuoteTechnicalSheetAPI } from "@/feature/quote/api/technicalSheet.api"

// "Descargar hoja técnica de costos" de una cotización guardada (Admin → Cotizaciones), junto a su ficha de producción.
// El servidor la arma con lo que la cotización congeló al guardarse; no recalcula con los costos de hoy. Costos
// internos: solo con quotes:view y quotes:technicalSheet (administración y gerencia); el backend exige lo mismo.
export function SavedQuoteTechnicalSheetButton({ quoteId }: Readonly<{ quoteId: number }>) {
    const { t } = useTranslation()
    const { hasPermission } = usePermission()
    const download = useMutation({
        mutationFn: () => downloadSavedQuoteTechnicalSheetAPI(quoteId),
        onSuccess: ({ blob, fileName }) => downloadBlob(blob, fileName),
        onError: error => showErrorToast(error),
    })
    if (!hasPermission("quotes:view") || !hasPermission("quotes:technicalSheet")) return null

    return <Button type="button" variant="secondary" disabled={download.isPending} aria-busy={download.isPending} onClick={() => download.mutate()}>
        <FileSpreadsheet size={16} aria-hidden="true" />
        {t(download.isPending ? "technicalSheet.pending" : "technicalSheet.button")}
    </Button>
}
