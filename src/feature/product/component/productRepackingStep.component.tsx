import { useState } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useTranslation } from "react-i18next"
import { Link } from "react-router-dom"
import { toast } from "sonner"
import { createRepackingCapacityAPI } from "@/feature/rawMaterialTransformation/api/repackingCapacity.api"
import { getOperationMaintenanceOptionsAPI } from "@/feature/rawMaterialTransformation/api/transformationConfiguration.api"
import { repackingCapacityFormSchema } from "@/feature/rawMaterialTransformation/schema/repackingCapacity.schema"
import type { RepackingCapacityFormValues } from "@/feature/rawMaterialTransformation/schema/repackingCapacity.schema"
import type { ProductSetup, ProductSetupVariant } from "@/feature/product/schema/productSetup.schema"
import { usePermission } from "@/shared/auth/usePermission"
import { Button } from "@/shared/component/button.component"
import { Checkbox } from "@/shared/component/checkbox.component"
import { FormField } from "@/shared/component/formField.component"
import { Input } from "@/shared/component/input.component"
import { Modal } from "@/shared/component/modal.component"
import { Select } from "@/shared/component/select.component"
import { Table, TableBody, TableContainer, TableEmpty, TableHead, TableRow, Td, Th } from "@/shared/component/table.component"
import { toOptionalNumber } from "@/shared/form/toOptionalNumber"
import { numberLocale } from "@/shared/format/number"
import { getFieldErrorMessage } from "@/shared/i18n/getFieldErrorMessage"
import { showErrorToast } from "@/shared/i18n/showErrorToast"

type Presentation = NonNullable<ProductSetupVariant["presentation"]>

// Crea el rendimiento de reempaque de UNA presentación sin salir del producto. Se guarda en el catálogo de
// rendimientos (no en el producto): cualquier otro producto con esa presentación ya lo encuentra listo.
function ConfigureRepackingModal({ presentation, onClose, onSaved }: Readonly<{ presentation: Presentation; onClose: () => void; onSaved: () => void }>) {
    const { t } = useTranslation()
    const options = useQuery({ queryKey: ["operationOptions", "maintenance"], queryFn: getOperationMaintenanceOptionsAPI, retry: false })
    const { register, handleSubmit, formState: { errors } } = useForm<RepackingCapacityFormValues>({
        resolver: zodResolver(repackingCapacityFormSchema),
        defaultValues: { presentationId: presentation.id, isProvisional: true, isActive: true },
    })
    const save = useMutation({
        mutationFn: createRepackingCapacityAPI,
        onSuccess: data => { if (data) toast.success(data.message); onSaved() },
        onError: error => showErrorToast(error),
    })
    const disabled = save.isPending || options.isPending || options.isError
    return (
        <Modal title={t("productSetup.repacking.configureTitle", { presentation: presentation.displayLabel })} onClose={onClose}>
            <p className="mb-4 text-sm text-ink-600">{t("productSetup.repacking.configureHint")}</p>
            <form onSubmit={handleSubmit(values => save.mutate({ ...values, presentationId: presentation.id }))} noValidate>
                {(options.isPending || options.isError) && <p role={options.isError ? "alert" : "status"} className="mb-4 text-ink-600">{t(options.isError ? "common.loadError" : "common.loading")}</p>}
                <FormField label={t("lineCapacity.template")} htmlFor="setupRepackingTemplate" error={errors.templateId ? t("lineCapacity.repacking.templateRequired") : undefined} required>
                    <Select id="setupRepackingTemplate" disabled={disabled} hasError={!!errors.templateId} defaultValue="" {...register("templateId", { setValueAs: toOptionalNumber })}>
                        <option value="" disabled>{t("common.selectPlaceholder")}</option>
                        {(options.data?.templates ?? []).map(template => <option key={template.id} value={template.id}>{template.code} · {template.displayName}</option>)}
                    </Select>
                </FormField>
                <FormField label={t("lineCapacity.capacity")} htmlFor="setupRepackingCapacity" error={errors.capacityLbPerHour ? getFieldErrorMessage(t, errors.capacityLbPerHour) ?? t("lineCapacity.repacking.capacityRequired") : undefined} required>
                    <Input id="setupRepackingCapacity" type="number" step="any" min={0} disabled={disabled} hasError={!!errors.capacityLbPerHour} {...register("capacityLbPerHour", { setValueAs: toOptionalNumber })} />
                </FormField>
                <Checkbox id="setupRepackingProvisional" disabled={disabled} label={t("lineCapacity.repacking.provisionalLabel")} className="-mx-3 mb-5" {...register("isProvisional")} />
                <div className="flex gap-3">
                    <Button type="submit" disabled={disabled}>{save.isPending ? t("common.saving") : t("common.save")}</Button>
                    <Button type="button" variant="secondary" onClick={onClose}>{t("common.cancel")}</Button>
                </div>
            </form>
        </Modal>
    )
}

// Paso "Reempaque": por cada SKU que sale desde bodega, qué plantilla y qué lb/h se aplican (las mismas que
// usará la cotización). Si falta el rendimiento de su presentación, [Configurar] lo crea ahí mismo.
export function ProductRepackingStep({ setup }: Readonly<{ setup: ProductSetup }>) {
    const { t, i18n } = useTranslation()
    const queryClient = useQueryClient()
    const { hasPermission } = usePermission()
    const [configuring, setConfiguring] = useState<Presentation | null>(null)
    const canConfigure = hasPermission("transformationSettings:create")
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
                            <Td>{variant.repacking.status === "missing" && variant.presentation && (canConfigure
                                ? <Button type="button" variant="secondary" onClick={() => setConfiguring(variant.presentation)}>{t("productSetup.repacking.configure")}</Button>
                                : <span className="text-sm text-ink-600">{t("productSetup.repacking.askConfigure")}</span>)}</Td>
                        </TableRow>)}
                        {setup.variants.length === 0 && <TableEmpty colSpan={5} message={t("productSetup.issues.no_sku")} />}
                    </TableBody>
                </Table>
            </TableContainer>
            <p className="text-sm text-ink-600">{t("productSetup.repacking.catalogHint")} <Link className="font-medium underline" to="/admin/line-capacities">{t("lineCapacity.title")}</Link></p>
            {configuring && <ConfigureRepackingModal presentation={configuring} onClose={() => setConfiguring(null)} onSaved={() => {
                setConfiguring(null)
                void queryClient.invalidateQueries({ queryKey: ["productSetup"] })
                void queryClient.invalidateQueries({ queryKey: ["repackingCapacities"] })
            }} />}
        </div>
    )
}
