import { TemplateCatalogActions } from "@/feature/rawMaterialTransformation/component/templateCatalogActions.component"
import { useState } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useTranslation } from "react-i18next"
import { toast } from "sonner"
import { createRepackingCapacityAPI, getRepackingCapacitiesAPI, updateRepackingCapacityAPI } from "@/feature/rawMaterialTransformation/api/repackingCapacity.api"
import { getOperationMaintenanceOptionsAPI } from "@/feature/rawMaterialTransformation/api/transformationConfiguration.api"
import { repackingCapacityFormSchema } from "@/feature/rawMaterialTransformation/schema/repackingCapacity.schema"
import type { RepackingCapacity, RepackingCapacityFormValues } from "@/feature/rawMaterialTransformation/schema/repackingCapacity.schema"
import { getPresentationsAPI } from "@/feature/presentation/api/presentation.api"
import { usePermission } from "@/shared/auth/usePermission"
import { Button } from "@/shared/component/button.component"
import { Card } from "@/shared/component/card.component"
import { Checkbox } from "@/shared/component/checkbox.component"
import { FormField } from "@/shared/component/formField.component"
import { Input } from "@/shared/component/input.component"
import { Select } from "@/shared/component/select.component"
import { Table, TableBody, TableContainer, TableEmpty, TableHead, TableRow, Td, Th } from "@/shared/component/table.component"
import { toOptionalNumber } from "@/shared/form/toOptionalNumber"
import { getFieldErrorMessage } from "@/shared/i18n/getFieldErrorMessage"
import { showErrorToast } from "@/shared/i18n/showErrorToast"
import { numberLocale } from "@/shared/format/number"

const EMPTY: Partial<RepackingCapacityFormValues> = { presentationId: null, isProvisional: true, isActive: true }

export function RepackingCapacitySection() {
    const { t, i18n } = useTranslation()
    const { hasPermission } = usePermission()
    const queryClient = useQueryClient()
    const [editing, setEditing] = useState<RepackingCapacity | null>(null)
    const canWrite = hasPermission(editing ? "transformationSettings:edit" : "transformationSettings:create")

    const capacities = useQuery({ queryKey: ["repackingCapacities"], queryFn: getRepackingCapacitiesAPI })
    const options = useQuery({ queryKey: ["operationOptions", "maintenance"], queryFn: getOperationMaintenanceOptionsAPI, retry: false })
    const presentations = useQuery({ queryKey: ["presentations"], queryFn: getPresentationsAPI })
    const rate = options.data?.rate ? Number(options.data.rate.gtqPerUsd) : null
    const catalogsLoading = options.isPending || presentations.isPending
    const catalogsError = options.isError || presentations.isError

    const { register, handleSubmit, reset, formState: { errors } } = useForm<RepackingCapacityFormValues>({ resolver: zodResolver(repackingCapacityFormSchema), defaultValues: EMPTY })

    const onSaved = (message: string) => {
        queryClient.invalidateQueries({ queryKey: ["repackingCapacities"] })
        toast.success(message)
        setEditing(null)
        reset(EMPTY)
    }
    const save = useMutation({
        mutationFn: (values: RepackingCapacityFormValues) => editing
            ? updateRepackingCapacityAPI(editing.id, { ...values, expectedVersion: editing.revision })
            : createRepackingCapacityAPI(values),
        onSuccess: data => data && onSaved(data.message),
        onError: error => showErrorToast(error),
    })
    const formDisabled = save.isPending || catalogsLoading || catalogsError

    function startEdit(row: RepackingCapacity) {
        setEditing(row)
        reset({ templateId: row.template.id, presentationId: row.presentation?.id ?? null, capacityLbPerHour: row.capacityLbPerHour, isProvisional: row.isProvisional, isActive: row.isActive })
    }

    const amount = (value: number, digits = 4) => value.toLocaleString(numberLocale(i18n.language), { maximumFractionDigits: digits })
    const costPerPound = (row: RepackingCapacity) => {
        const gtq = row.template.hourlyCostGtq / row.capacityLbPerHour
        return rate ? `Q ${amount(gtq, 6)} · USD ${amount(gtq / rate, 6)}` : `Q ${amount(gtq, 6)}`
    }

    return <Card className="mt-6">
        <h2 className="text-lg font-semibold text-ink-900">{t("lineCapacity.repacking.title")}</h2>
        <p className="mt-1 mb-4 max-w-3xl text-sm text-ink-600">{t("lineCapacity.repacking.description")}</p>
        <TableContainer className="mb-6">
            <Table>
                <TableHead><TableRow>
                    <Th>{t("lineCapacity.repacking.presentation")}</Th>
                    <Th>{t("lineCapacity.template")}</Th>
                    <Th>{t("lineCapacity.capacity")}</Th>
                    <Th>{t("lineCapacity.repacking.costPerPound")}</Th>
                    <Th>{t("lineCapacity.status")}</Th>
                    <Th>{t("common.actions")}</Th>
                </TableRow></TableHead>
                <TableBody>
                    {(capacities.data ?? []).map(row => <TableRow key={row.id}>
                        <Td>{row.presentation?.displayLabel ?? <strong>{t("lineCapacity.repacking.general")}</strong>}</Td>
                        <Td>{row.template.code}<span className="block text-xs text-ink-600">{row.template.lineName} · {row.template.displayName}</span></Td>
                        <Td className="tabular-nums font-semibold">{amount(row.capacityLbPerHour)}</Td>
                        <Td className="tabular-nums">{costPerPound(row)}</Td>
                        <Td>
                            {row.isActive ? t("lineCapacity.active") : <span className="text-ink-600">{t("lineCapacity.inactive")}</span>}
                            {row.isProvisional && <span className="ml-2 rounded-chip border border-warning-border bg-warning-bg px-2 py-0.5 text-xs font-medium text-ink-900">{t("lineCapacity.repacking.provisional")}</span>}
                        </Td>
                        <Td>{hasPermission("transformationSettings:edit") && <Button type="button" variant="secondary" disabled={save.isPending} onClick={() => startEdit(row)}>{t("common.edit")}</Button>}</Td>
                    </TableRow>)}
                    {capacities.isPending && <TableEmpty colSpan={6} message={t("common.loading")} />}
                    {capacities.isError && <TableEmpty colSpan={6} message={t("common.loadError")} />}
                    {!capacities.isError && capacities.data?.length === 0 && <TableEmpty colSpan={6} message={t("lineCapacity.repacking.empty")} />}
                </TableBody>
            </Table>
        </TableContainer>

        {canWrite && <form onSubmit={handleSubmit(values => { if (!formDisabled) save.mutate(values) })} className="grid gap-x-4 sm:grid-cols-2">
            {(catalogsLoading || catalogsError) && <p role={catalogsError ? "alert" : "status"} className="mb-4 text-ink-600 sm:col-span-2">{t(catalogsError ? "common.loadError" : "common.loading")}</p>}
            <FormField label={t("lineCapacity.template")} htmlFor="repackingTemplate" error={errors.templateId ? t("lineCapacity.repacking.templateRequired") : undefined} required>
                <Select id="repackingTemplate" disabled={formDisabled} hasError={!!errors.templateId} defaultValue="" {...register("templateId", { setValueAs: toOptionalNumber })}>
                    <option value="" disabled>{t("common.selectPlaceholder")}</option>
                    {(options.data?.templates ?? []).map(template => <option key={template.id} value={template.id}>{template.code} · {template.displayName} · {template.lineName}</option>)}
                </Select>
                <TemplateCatalogActions onRefresh={() => { void options.refetch() }} isRefreshing={options.isFetching || save.isPending} />
            </FormField>
            <FormField label={t("lineCapacity.repacking.presentation")} htmlFor="repackingPresentation">
                <Select id="repackingPresentation" disabled={formDisabled} {...register("presentationId", { setValueAs: (value: string) => value === "" || value == null ? null : Number(value) })}>
                    <option value="">{t("lineCapacity.repacking.general")}</option>
                    {(presentations.data?.data ?? []).map(presentation => <option key={presentation.id} value={presentation.id}>{presentation.displayLabel}</option>)}
                </Select>
            </FormField>
            <FormField label={t("lineCapacity.capacity")} htmlFor="repackingCapacity" error={errors.capacityLbPerHour ? getFieldErrorMessage(t, errors.capacityLbPerHour) ?? t("lineCapacity.repacking.capacityRequired") : undefined} required>
                <Input id="repackingCapacity" disabled={formDisabled} type="number" step="any" min={0} hasError={!!errors.capacityLbPerHour} {...register("capacityLbPerHour", { setValueAs: toOptionalNumber })} />
            </FormField>
            <div className="mb-5 flex flex-col justify-end gap-1">
                <Checkbox id="repackingProvisional" disabled={formDisabled} label={t("lineCapacity.repacking.provisionalLabel")} className="-mx-3" {...register("isProvisional")} />
                <Checkbox id="repackingActive" disabled={formDisabled} label={t("lineCapacity.active")} className="-mx-3" {...register("isActive")} />
            </div>
            <div className="flex gap-3 sm:col-span-2">
                <Button type="submit" disabled={formDisabled}>{editing ? t("common.save") : t("lineCapacity.repacking.add")}</Button>
                {editing && <Button type="button" variant="secondary" disabled={save.isPending} onClick={() => { setEditing(null); reset(EMPTY) }}>{t("common.cancel")}</Button>}
            </div>
        </form>}
    </Card>
}
