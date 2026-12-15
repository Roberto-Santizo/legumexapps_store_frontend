import { CheckCircle2 } from "lucide-react"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useTranslation } from "react-i18next"
import { useNavigate } from "react-router-dom"
import { toast } from "sonner"
import { completeProductSetupAPI } from "@/feature/product/api/product.api"
import type { ProductSetup } from "@/feature/product/schema/productSetup.schema"
import { ProductSetupIssues } from "@/feature/product/component/productSetupIssues.component"
import { Button } from "@/shared/component/button.component"
import { Table, TableBody, TableContainer, TableHead, TableRow, Td, Th } from "@/shared/component/table.component"
import { showErrorToast } from "@/shared/i18n/showErrorToast"

function OriginBadge({ origin }: Readonly<{ origin: "plant" | "imported" }>) {
    const { t } = useTranslation()
    return <span className="ml-2 rounded-chip border border-line px-2 py-0.5 text-xs font-medium text-ink-900">{t(`productSetup.origin.${origin}`)}</span>
}

// Composición con su trazabilidad: PCS ← transformación (origen y revisión) · PCI ← importada.
export function ProductCompositionTrace({ setup }: Readonly<{ setup: ProductSetup }>) {
    const { t } = useTranslation()
    const rows = setup.rawMaterials.filter(row => row.isActive)
    if (!rows.length) return null
    return (
        <ul className="space-y-2">
            {rows.map(row => <li key={row.id} className="rounded-action border border-line bg-surface p-3 text-sm">
                <span className="font-semibold tabular-nums">{`${row.poundsPerBox} lb · `}{row.percentage} %</span> · {row.code} — {row.displayName}<OriginBadge origin={row.origin} />
                <span className="mt-1 block text-ink-600">
                    {row.origin === "imported"
                        ? t("productSetup.trace.imported")
                        : row.transformation
                            ? t("productSetup.trace.transformed", { source: `${row.transformation.sourceCode} — ${row.transformation.sourceName}`, revision: row.transformation.revision })
                            : t("productSetup.trace.plantWithoutTransformation")}
                </span>
            </li>)}
        </ul>
    )
}

// Último paso: resumen de todo lo capturado y botón Finalizar (el producto sale del borrador y entra a los cotizadores).
export function ProductSetupSummary({ setup }: Readonly<{ setup: ProductSetup }>) {
    const { t } = useTranslation()
    const queryClient = useQueryClient()
    const navigate = useNavigate()
    const complete = useMutation({
        mutationFn: () => completeProductSetupAPI(setup.productId),
        onSuccess: data => {
            if (data) toast.success(data.message)
            void queryClient.invalidateQueries({ queryKey: ["productSetup"] })
            void queryClient.invalidateQueries({ queryKey: ["products"] })
            void queryClient.invalidateQueries({ queryKey: ["product", setup.productId] })
            // Terminado el recorrido, vuelve al listado de productos.
            navigate("/admin/products")
        },
        onError: error => showErrorToast(error),
    })
    const pending = setup.steps.filter(step => step.status === "pending" && step.key !== "summary")
    const finished = setup.setupStatus !== "draft"
    // PCT: el reempaque no aplica y no se muestra (tampoco en la barra de pasos).
    const showRepacking = setup.steps.some(step => step.key === "repacking" && step.status !== "not_applicable")

    return (
        <div className="space-y-6">
            <section>
                <h3 className="mb-2 font-semibold text-ink-900">{t("productSetup.summary.supplyRoute")}</h3>
                <p className="text-sm">{setup.supplyRoute ? t(`productSetup.supplyRoute.options.${setup.supplyRoute}.title`) : "-"}
                    {setup.hasImportedRawMaterial && <span className="block text-ink-600">{t("productSetup.summary.importedForcesWarehouse")}</span>}</p>
            </section>

            {!setup.isJuice && <section>
                <h3 className="mb-2 font-semibold text-ink-900">{t("productSetup.steps.rawMaterials")}</h3>
                <ProductCompositionTrace setup={setup} />
                <p className="mt-2 text-sm text-ink-600">{t("productSetup.summary.ingredients", { count: setup.ingredientCount })}</p>
            </section>}

            <section>
                <h3 className="mb-2 font-semibold text-ink-900">{t("productSetup.summary.skus")}</h3>
                <TableContainer>
                    <Table>
                        <TableHead><TableRow>
                            <Th>{t("productSetup.summary.sku")}</Th>
                            <Th>{t("productSetup.summary.presentation")}</Th>
                            <Th>{t("productSetup.summary.route")}</Th>
                            <Th>{t("productSetup.steps.packaging")}</Th>
                            {showRepacking && <Th>{t("productSetup.steps.repacking")}</Th>}
                        </TableRow></TableHead>
                        <TableBody>
                            {setup.variants.map(variant => <TableRow key={variant.id}>
                                <Td className="font-mono text-sm">{variant.skuCode}</Td>
                                <Td>{variant.presentation?.displayLabel ?? "-"}</Td>
                                <Td>{t(`productVariant.form.fulfillmentRouteShort.${variant.fulfillmentRoute}`)}</Td>
                                <Td className="text-sm">{t("productSetup.summary.packagingCounts", { unit: variant.packaging.unit, intermediate: variant.packaging.intermediate,
                                    pallet: variant.packaging.usesPalletKit ? t("productSetup.summary.palletKit") : variant.packaging.pallet })}</Td>
                                {showRepacking && <Td className="text-sm">{variant.repacking.status === "ready" ? `${variant.repacking.templateCode} · ${variant.repacking.capacityLbPerHour} lb/h`
                                    : variant.repacking.status === "missing" ? <span className="text-danger">{t(`productSetup.issues.${variant.repacking.code}`)}</span>
                                        : t("productSetup.repacking.notApplicable")}</Td>}
                            </TableRow>)}
                        </TableBody>
                    </Table>
                </TableContainer>
            </section>

            {pending.length > 0 && <section className="rounded-lg border border-warning-border bg-warning-bg p-4">
                <h3 className="mb-2 font-semibold text-ink-900">{t("productSetup.summary.pendingTitle")}</h3>
                {pending.map(step => <div key={step.key} className="mb-2">
                    <p className="text-sm font-medium">{t(`productSetup.steps.${step.key}`)}</p>
                    <ProductSetupIssues issues={step.issues} />
                </div>)}
            </section>}

            {/* Un producto terminado (o cargado por Excel) con pendientes sale en los cotizadores, pero no se puede
                cotizar hasta resolverlos: no se presenta como completo. */}
            {finished && pending.length > 0
                ? <p role="status" className="text-sm font-medium text-ink-900">{t("productSetup.summary.finishedWithPending")}</p>
                : finished
                ? <p role="status" className="flex items-center gap-2 font-medium text-brand-700"><CheckCircle2 size={20} aria-hidden="true" />{t("productSetup.summary.finished")}</p>
                : <div>
                    <Button type="button" disabled={!setup.complete || complete.isPending} onClick={() => complete.mutate()}>
                        {complete.isPending ? t("common.saving") : t("productSetup.summary.finish")}
                    </Button>
                    <p className="mt-2 text-sm text-ink-600">{t(setup.complete ? "productSetup.summary.finishHint" : "productSetup.summary.finishBlocked")}</p>
                </div>}
        </div>
    )
}
