import { useConfirm } from "@/shared/hook/useConfirm"
import { toExactNumberOrNaN } from "@/shared/form/parseExactNumber"
import { useId, useState } from "react"
import { useForm } from "react-hook-form"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useTranslation } from "react-i18next"
import { toast } from "sonner"
import { createLineCapacityAPI, updateLineCapacityAPI } from "@/feature/rawMaterialTransformation/api/lineCapacity.api"
import type { LineCapacity } from "@/feature/rawMaterialTransformation/schema/transformationOperation.schema"
import { ManHoursHelper } from "@/feature/rawMaterialTransformation/component/manHoursHelper.component"
import type { ManHoursContext } from "@/feature/rawMaterialTransformation/component/manHoursHelper.component"
import { usePermission } from "@/shared/auth/usePermission"
import { Button } from "@/shared/component/button.component"
import { FormField } from "@/shared/component/formField.component"
import { Input } from "@/shared/component/input.component"
import { numberLocale } from "@/shared/format/number"
import { showErrorToast } from "@/shared/i18n/showErrorToast"

type Props = {
    // SKU de salida de la ruta: el rendimiento es de esta línea con ese SKU, en libras del SKU.
    skuCode: string
    templateId: number
    capacity?: LineCapacity
    onSaved: () => void
    // Datos de la ruta para el ayudante de horas-hombre (HH) de la hoja técnica.
    manHours?: ManHoursContext
}
type Values = { capacityLbPerHour: number }

// The parent keys this editor by SKU/template/revision so a different selection gets a fresh draft.
export function StageCapacityInlineEditor({ skuCode, templateId, capacity, onSaved, manHours }: Readonly<Props>) {
    const { t, i18n } = useTranslation()
    const confirm = useConfirm()
    const { hasPermission } = usePermission()
    const queryClient = useQueryClient()
    const id = useId()
    const [editing, setEditing] = useState(false)
    const [failure, setFailure] = useState<string | null>(null)
    const canWrite = hasPermission(capacity ? "transformationSettings:edit" : "transformationSettings:create")
    const { register, handleSubmit, reset, setValue, formState: { errors } } = useForm<Values>({
        defaultValues: { capacityLbPerHour: capacity?.capacityLbPerHour },
    })
    const sku = skuCode.trim().toUpperCase()
    const save = useMutation({
        mutationFn: (values: Values) => capacity
            ? updateLineCapacityAPI(capacity.id, { ...values, isPrimary: capacity.isPrimary, isActive: capacity.isActive, expectedVersion: capacity.revision })
            : createLineCapacityAPI({ ...values, skuCode: sku, templateId, isPrimary: false, isActive: true }),
        onSuccess: async response => {
            if (!response) return
            await Promise.all(["lineCapacities", "operationOptions", "operationConfigurations", "rawMaterialTransformations", "rawMaterials", "rawMaterial"]
                .map(key => queryClient.invalidateQueries({ queryKey: [key] })))
            setEditing(false)
            setFailure(null)
            toast.success(response.message)
            onSaved()
        },
        onError: error => {
            setFailure(error instanceof Error ? error.message : t("common.loadError"))
            showErrorToast(error)
        },
    })
    const submit = handleSubmit(async values => {
        if (!canWrite || !sku || !Number.isFinite(templateId) || templateId <= 0 || save.isPending) return
        const changed = capacity && values.capacityLbPerHour !== capacity.capacityLbPerHour
        if (changed && capacity.transformationCount > 0 && !await confirm({ title: t("lineCapacity.inline.save"), message: t("lineCapacity.recalculationWarning", { count: capacity.transformationCount }), confirmLabel: t("lineCapacity.inline.save") })) return
        setFailure(null)
        save.mutate(values)
    })
    return <div className="min-w-0 space-y-2" onKeyDown={event => {
        if (event.key === "Enter") { event.preventDefault(); event.stopPropagation(); if (!capacity || editing) submit() }
    }}>
        {capacity ? <>
            <div className="flex flex-wrap items-center gap-2">
                <p className="min-w-0 break-words text-sm tabular-nums text-ink-900">{t("lineCapacity.inline.value", { value: capacity.capacityLbPerHour.toLocaleString(numberLocale(i18n.language), { maximumFractionDigits: 4 }), sku: capacity.skuCode })}</p>
                {canWrite && !editing && <Button type="button" variant="secondary" onClick={() => { reset({ capacityLbPerHour: capacity.capacityLbPerHour }); setEditing(true) }}>{t("lineCapacity.inline.edit")}</Button>}
            </div>
            <p className="text-xs text-ink-600">{t("lineCapacity.fromCatalog")}</p>
        </> : <p className="text-sm text-ink-600">{t("lineCapacity.missingShort")}</p>}
        {canWrite && (!capacity || editing) && <fieldset disabled={save.isPending}>
            <FormField label={t("lineCapacity.capacity")} htmlFor={`${id}-value`} required error={errors.capacityLbPerHour ? t("transformationOperation.validation") : undefined}>
                <Input id={`${id}-value`} type="number" step="any" min="0" inputMode="decimal" hasError={!!errors.capacityLbPerHour}
                    {...register("capacityLbPerHour", { setValueAs: toExactNumberOrNaN, validate: value => Number.isFinite(value) && value > 0 })} />
                <p className="mt-1 text-xs text-ink-600">{t("lineCapacity.inline.measuredIn", { sku: sku || "—" })}</p>
            </FormField>
            {/* Las lb/h se miden en libras del SKU de salida: el ayudante HH usa 100 % de conversión. */}
            {manHours && <div className="mb-3"><ManHoursHelper {...manHours} inputState={manHours.targetState ?? "frozen"} targetState={manHours.targetState ?? "frozen"}
                onUse={value => setValue("capacityLbPerHour", value, { shouldDirty: true, shouldValidate: true })} /></div>}
            {!sku && <p role="alert" className="mb-2 text-sm text-danger">{t("lineCapacity.inline.skuMissing")}</p>}
            {failure && <p role="alert" className="mb-2 break-words text-sm text-danger">{failure}</p>}
            <div className="flex flex-wrap gap-2">
                <Button type="button" disabled={!sku || !Number.isFinite(templateId) || templateId <= 0 || save.isPending} onClick={submit}>{t(save.isPending ? "common.saving" : "lineCapacity.inline.save")}</Button>
                {capacity && <Button type="button" variant="secondary" onClick={() => { setEditing(false); setFailure(null) }}>{t("common.cancel")}</Button>}
            </div>
        </fieldset>}
    </div>
}
