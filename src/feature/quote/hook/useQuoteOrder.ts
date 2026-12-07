import { useState } from "react"
import type { QuoteWizardStep } from "@/feature/quote/component/quoteCalculatorForm.component"
import type { QuoteCalculation, QuoteDocumentLine, RepresentativeQuoteLine } from "@/feature/quote/schema/quote.schema"

// "Pedido en curso" del wizard de producto definido, compartido por el cotizador del representante
// (quoteRequest.page.tsx) y el interno del admin (adminQuoteCalculator.page.tsx): currentResult es lo
// recién calculado en este paso, quotedLines lo acumulado en la sesión (solo en pantalla; cada
// línea del representante ya es su propia fila Quote). onNewQuote corre al empezar otra cotización.
// Line: la línea del admin (con montos) o la del representante (sin montos).
export function useQuoteOrder<Line extends RepresentativeQuoteLine = QuoteCalculation>(onNewQuote?: () => void, sharedOrder?: { lines: QuoteDocumentLine[]; addLine: (line: QuoteDocumentLine) => void; clear: () => void }) {
    const [currentResult, setCurrentResult] = useState<Line | null>(null)
    const [quotedLines, setQuotedLines] = useState<Line[]>([])
    const [wizardStep, setWizardStep] = useState<QuoteWizardStep>("mode")
    const [formResetKey, setFormResetKey] = useState(0)

    // Línea calculada en esta pasada del asistente (hasta "Cotizar otro producto"): volver con "Editar" y
    // recalcular puede reemplazarla en vez de sumar otra (solo en el pedido local del admin, sin guardar).
    const [sessionLine, setSessionLine] = useState<Line | null>(null)
    const addQuotedLine = (line: Line, replacePrevious = false) => {
        const previous = sessionLine
        setSessionLine(line)
        setCurrentResult(line)
        if (replacePrevious && previous && !sharedOrder) {
            setQuotedLines((lines) => lines.map((item) => item === previous ? line : item))
            return
        }
        setQuotedLines((lines) => [...lines, line])
        sharedOrder?.addLine(line)
    }
    const previousSessionLine = () => sessionLine

    const clearCurrentResult = () => setCurrentResult(null)

    const handleStepChange = (nextStep: QuoteWizardStep) => {
        setWizardStep(nextStep)
        if (nextStep !== "total") {
            setCurrentResult(null)
        }
    }

    const handleQuoteAnother = () => {
        setSessionLine(null)
        setCurrentResult(null)
        setWizardStep("mode")
        setFormResetKey((key) => key + 1)
        onNewQuote?.()
    }

    const handleClearOrder = () => {
        setQuotedLines([])
        sharedOrder?.clear()
        handleQuoteAnother()
    }

    return {
        currentResult,
        quotedLines: sharedOrder?.lines ?? quotedLines,
        wizardStep,
        formResetKey,
        addQuotedLine,
        previousSessionLine,
        clearCurrentResult,
        handleStepChange,
        handleQuoteAnother,
        handleClearOrder,
    }
}
