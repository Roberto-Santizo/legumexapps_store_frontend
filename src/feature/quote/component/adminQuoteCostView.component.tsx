import { useQuery } from "@tanstack/react-query"
import { useTranslation } from "react-i18next"
import { QuoteCostTable } from "@/feature/quote/component/quoteCostTable.component"
import { QuoteResultCard } from "@/feature/quote/component/quoteResultCard.component"
import type { QuoteDocumentLine } from "@/feature/quote/schema/quote.schema"
import type { QuoteProfitLine } from "@/feature/quote/schema/quoteOrderReview.schema"
import { Spinner } from "@/shared/component/spinner.component"

type Props = {
    result: QuoteDocumentLine | null
    isPending: boolean
    profit?: Pick<QuoteProfitLine, "netPounds" | "profitPerPound" | "profitTotal" | "finalPrice"> | null
}

// Cotización vista por administración y gerencia: la tarjeta de siempre (total, palets, término) con UNA tabla
// detallada de costos como la hoja técnica (Excel) en lugar de los bloques, cerrando con costo → ganancia →
// precio final. Si la tabla no se puede cargar, muestra el desglose de siempre y lo avisa.
export function AdminQuoteCostView({ result, isPending, profit = null }: Readonly<Props>) {
    const { t } = useTranslation()
    const detail = useQuery({
        queryKey: ["quoteCostDetail", result ? JSON.stringify(result) : null],
        // Import diferido: la API se carga solo al pedir la tabla (las pantallas que no la piden no la arrastran).
        queryFn: () => import("@/feature/quote/api/quoteCostDetail.api").then(api => api.getQuoteCostDetailAPI(result!)),
        enabled: !!result && !isPending,
        retry: false,
        staleTime: Infinity,
    })
    const rows = detail.data?.rows
    const table = rows && detail.data
        ? <QuoteCostTable technical={{ ...detail.data, rows }} profit={profit} />
        : detail.isPending ? <div className="flex justify-center py-6"><Spinner /></div> : undefined
    return <>
        <QuoteResultCard result={result} isPending={isPending} showCostBreakdown profit={profit} detailedCosts={result && !isPending ? table : undefined} />
        {result && !isPending && !detail.isPending && !rows && <p role="status" className="mt-2 text-xs text-warning-fg">{t("quote.costTable.loadError")}</p>}
    </>
}
