import { useState } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useTranslation } from "react-i18next"
import { Link } from "react-router-dom"
import { toast } from "sonner"
import { createLineCapacityAPI, getLineCapacitiesForSkuAPI, updateLineCapacityAPI } from "@/feature/rawMaterialTransformation/api/lineCapacity.api"
import { getOperationMaintenanceOptionsAPI } from "@/feature/rawMaterialTransformation/api/transformationConfiguration.api"
import { EXCHANGE_RATE_PATH } from "@/feature/rawMaterialTransformation/constant/transformationOperation.constant"
import { lineCapacityFormSchema } from "@/feature/rawMaterialTransformation/schema/transformationOperation.schema"
import type { ProductSetup, ProductSetupVariant } from "@/feature/product/schema/productSetup.schema"
import { usePermission } from "@/shared/auth/usePermission"
import { Button } from "@/shared/component/button.component"
import { FormField } from "@/shared/component/formField.component"
import { Input } from "@/shared/component/input.component"
import { Modal } from "@/shared/component/modal.component"
import { SearchableSelect } from "@/shared/component/searchableSelect.component"
import type { SearchableSelectOption } from "@/shared/component/searchableSelect.component"
import { Table, TableBody, TableContainer, TableEmpty, TableHead, TableRow, Td, Th } from "@/shared/component/table.component"
import { toOptionalNumber } from "@/shared/form/toOptionalNumber"
import { numberLocale } from "@/shared/format/number"
import { showErrorToast } from "@/shared/i18n/showErrorToast"
import { buttonClassName } from "@/shared/utils/buttonClassName"

// Faltantes que se resuelven eligiendo (o cambiando) la línea de reempaque del SKU.
const LINE_ISSUES = new Set(["repacking_capacity_missing", "repacking_line_ambiguous", "repacking_template_unavailable"])

// Elige la línea de reempaque del SKU sin salir del producto. Se guarda en Rendimientos por línea como la línea
// PRINCIPAL del SKU (el backend quita la marca a sus otras líneas). El rendimiento es de línea + SKU: si ya existe
// (por ejemplo, del archivo de planta) solo se muestra; únicamente se pide cuando esa línea no lo tiene.
function ConfigureRepackingModal({ skuCode, onClose, onSaved }: Readonly<{ skuCode: string; onClose: () => void; onSaved: () => void }>) {
    const { t, i18n } = useTranslation()
    const sku = skuCode.trim().toUpperCase()
    const options = useQuery({ queryKey: ["operationOptions", "maintenance"], queryFn: getOperationMaintenanceOptionsAPI, retry: false })
    const capacities = useQuery({ queryKey: ["lineCapacities", "sku", sku], queryFn: () => getLineCapacitiesForSkuAPI(sku), retry: false })
    const [chosenTemplateId, setChosenTemplateId] = useState<number | null | undefined>(undefined)
    const [capacityText, setCapacityText] = useState("")
    const [submitted, setSubmitted] = useState(false)
    const rows = capacities.data ?? []
    // Mientras no se elija otra, se propone la línea principal actual del SKU.
    const templateId = chosenTemplateId === undefined ? rows.find(row => row.isPrimary && row.isActive)?.template.id ?? null : chosenTemplateId
    const existing = templateId == null ? undefined : rows.find(row => row.template.id === templateId)
    const lbPerHour = (value: number) => value.toLocaleString(numberLocale(i18n.language), { maximumFractionDigits: 4 })
    const capacityOf = (id: number) => rows.find(row => row.template.id === id && row.isActive)
    const templateOptions: SearchableSelectOption[] = (options.data?.templates ?? [])
        .map(template => {
            const capacity = capacityOf(template.id)
            const base = `${template.code} · ${template.displayName}`
            return { value: template.id, searchText: base, label: capacity ? `${base} · ${t("productSetup.repacking.withCapacity", { value: lbPerHour(capacity.capacityLbPerHour) })}` : base }
        })
        // Primero las líneas donde este SKU ya tiene rendimiento.
        .sort((a, b) => Number(!!capacityOf(b.value)) - Number(!!capacityOf(a.value)) || a.label.localeCompare(b.label))
    const parsed = lineCapacityFormSchema.safeParse({ templateId: templateId ?? undefined, skuCode: sku,
        capacityLbPerHour: existing ? existing.capacityLbPerHour : toOptionalNumber(capacityText), isPrimary: true, isActive: true })
    const save = useMutation({
        mutationFn: async () => {
            if (!parsed.success) return undefined
            if (existing) return updateLineCapacityAPI(existing.id, { expectedVersion: existing.revision, capacityLbPerHour: existing.capacityLbPerHour, isPrimary: true, isActive: true })
            return createLineCapacityAPI(parsed.data)
        },
        onSuccess: data => { if (data) { toast.success(data.message); onSaved() } },
        onError: error => showErrorToast(error),
    })
    const loading = options.isPending || capacities.isPending
    const failed = options.isError || capacities.isError
    const disabled = save.isPending || loading || failed
    const alreadyPrimary = !!existing?.isPrimary && existing.isActive
    return (
        <Modal title={t("productSetup.repacking.configureTitle", { sku })} onClose={onClose}>
            <p className="mb-4 text-sm text-ink-600">{t("productSetup.repacking.configureHint")}</p>
            <form noValidate onSubmit={event => { event.preventDefault(); setSubmitted(true); if (parsed.success && !alreadyPrimary) save.mutate() }}>
                {(loading || failed) && <p role={failed ? "alert" : "status"} className="mb-4 text-ink-600">{t(failed ? "common.loadError" : "common.loading")}</p>}
                <FormField label={t("productSetup.repacking.line")} htmlFor="setupRepackingTemplate" required
                    error={submitted && templateId == null ? t("productSetup.repacking.lineRequired") : undefined}>
                    <SearchableSelect inputId="setupRepackingTemplate" isDisabled={disabled} hasError={submitted && templateId == null}
                        placeholder={t("productSetup.repacking.lineSearch")} options={templateOptions} maxMenuHeight={220}
                        value={templateOptions.find(option => option.value === templateId) ?? null}
                        filterOption={(option, input) => (option.data.searchText ?? option.label).toLowerCase().includes(input.trim().toLowerCase())}
                        onChange={option => { setChosenTemplateId(option?.value ?? null); setCapacityText("") }} />
                </FormField>
                {templateId != null && existing && <p role="status" className="mb-5 rounded-control border border-line bg-surface px-3 py-2 text-sm">
                    {t(alreadyPrimary ? "productSetup.repacking.alreadyPrimary" : "productSetup.repacking.existingCapacity", { value: lbPerHour(existing.capacityLbPerHour) })}
                </p>}
                {templateId != null && !existing && <>
                    <p className="mb-3 text-sm text-ink-600">{t("productSetup.repacking.capacityMissing")}</p>
                    <FormField label={t("productSetup.repacking.capacity")} htmlFor="setupRepackingCapacity" required
                        error={submitted && !parsed.success ? t("productSetup.repacking.capacityRequired") : undefined}>
                        <Input id="setupRepackingCapacity" type="number" step="any" min={0} disabled={disabled} hasError={submitted && !parsed.success}
                            value={capacityText} onChange={event => setCapacityText(event.target.value)} />
                    </FormField>
                </>}
                {/* Si la línea elegida ya es la principal no hay nada que guardar: solo se cierra. */}
                <div className="flex gap-3">
                    {alreadyPrimary
                        ? <Button type="button" variant="secondary" onClick={onClose}>{t("common.close")}</Button>
                        : <>
                            <Button type="submit" disabled={disabled}>{save.isPending ? t("common.saving") : t("common.save")}</Button>
                            <Button type="button" variant="secondary" onClick={onClose}>{t("common.cancel")}</Button>
                        </>}
                </div>
            </form>
        </Modal>
    )
}

// Paso "Reempaque": por cada SKU que sale desde bodega, qué plantilla y qué lb/h se aplican (las mismas que
// usará la cotización). [Configurar] / [Cambiar línea] eligen ahí mismo la línea de reempaque principal del SKU.
export function ProductRepackingStep({ setup }: Readonly<{ setup: ProductSetup }>) {
    const { t, i18n } = useTranslation()
    const queryClient = useQueryClient()
    const { hasPermission } = usePermission()
    const [configuring, setConfiguring] = useState<string | null>(null)
    // Crear un rendimiento nuevo y marcar uno existente como principal usan los dos permisos.
    const canConfigure = hasPermission("transformationSettings:create") && hasPermission("transformationSettings:edit")
    const canEditRate = hasPermission("transformationSettings:edit")
    const amount = (value: number, digits: number) => value.toLocaleString(numberLocale(i18n.language), { maximumFractionDigits: digits })

    function repackingCell(variant: ProductSetupVariant) {
        const repacking = variant.repacking
        if (repacking.status === "not_applicable") return <span className="text-ink-600">{t("productSetup.repacking.notApplicable")}</span>
        if (repacking.status === "ready") return <>
            <span className="font-medium">{repacking.templateCode}</span> · {amount(repacking.capacityLbPerHour, 4)} lb/h · USD {amount(repacking.valueUsdPerPound, 6)}/lb
            <span className="block text-xs text-ink-600">{repacking.templateName}{repacking.bySku ? ` · ${t("productSetup.repacking.bySku")}` : repacking.general ? ` · ${t("productSetup.repacking.general")}` : ""}</span>
            {repacking.isProvisional && <span className="mt-1 inline-block rounded-chip border border-warning-border bg-warning-bg px-2 py-0.5 text-xs font-medium text-ink-900">{t("lineCapacity.repacking.provisional")}</span>}
        </>
        return <span className="text-danger">{t(`productSetup.issues.${repacking.code}`)}</span>
    }

    // La acción depende de QUÉ falta: sin línea → elegirla; sin tipo de cambio → ir a capturarlo (elegir otra línea
    // no lo resuelve); ya listo → cambiar de línea. Otros faltantes (peso neto) se corrigen en su propio paso.
    function repackingAction(variant: ProductSetupVariant) {
        const repacking = variant.repacking
        if (repacking.status === "not_applicable") return null
        if (repacking.status === "missing" && repacking.code === "repacking_rate_required") {
            return canEditRate
                ? <Link className={buttonClassName("secondary")} to={EXCHANGE_RATE_PATH}>{t("productSetup.repacking.setRate")}</Link>
                : <span className="text-sm text-ink-600">{t("productSetup.repacking.askConfigure")}</span>
        }
        if (repacking.status === "missing" && !LINE_ISSUES.has(repacking.code)) return null
        if (!canConfigure) return repacking.status === "missing" ? <span className="text-sm text-ink-600">{t("productSetup.repacking.askConfigure")}</span> : null
        return <Button type="button" variant="secondary" onClick={() => setConfiguring(variant.skuCode)}>
            {t(repacking.status === "missing" ? "productSetup.repacking.configure" : "productSetup.repacking.change")}</Button>
    }

    return (
        <div>
            <TableContainer className="mb-4">
                <Table>
                    <TableHead><TableRow>
                        <Th>{t("productSetup.summary.sku")}</Th>
                        <Th>{t("productSetup.summary.presentation")}</Th>
                        <Th>{t("productSetup.summary.route")}</Th>
                        <Th>{t("productSetup.repacking.applied")}</Th>
                        <Th>{t("common.actions")}</Th>
                    </TableRow></TableHead>
                    <TableBody>
                        {setup.variants.map(variant => <TableRow key={variant.id}>
                            <Td className="font-mono text-sm">{variant.skuCode}</Td>
                            <Td>{variant.presentation?.displayLabel ?? "-"}</Td>
                            <Td>{t(`productVariant.form.fulfillmentRouteShort.${variant.fulfillmentRoute}`)}
                                {variant.fulfillmentSource === "imported" && <span className="block text-xs text-ink-600">{t("productSetup.repacking.forcedByImported")}</span>}</Td>
                            <Td>{repackingCell(variant)}</Td>
                            <Td>{repackingAction(variant)}</Td>
                        </TableRow>)}
                        {setup.variants.length === 0 && <TableEmpty colSpan={5} message={t("productSetup.issues.no_sku")} />}
                    </TableBody>
                </Table>
            </TableContainer>
            <p className="text-sm text-ink-600">{t("productSetup.repacking.catalogHint")} <Link className="font-medium underline" to="/admin/line-capacities">{t("lineCapacity.title")}</Link></p>
            {configuring && <ConfigureRepackingModal skuCode={configuring} onClose={() => setConfiguring(null)} onSaved={() => {
                setConfiguring(null)
                void queryClient.invalidateQueries({ queryKey: ["productSetup"] })
                void queryClient.invalidateQueries({ queryKey: ["lineCapacities"] })
            }} />}
        </div>
    )
}
