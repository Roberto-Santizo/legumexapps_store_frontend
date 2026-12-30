import { useEffect, useRef, useState } from "react"
import { useQuery } from "@tanstack/react-query"
import { useTranslation } from "react-i18next"
import { useNavigate } from "react-router-dom"
import { useWatch } from "react-hook-form"
import type { Control, FieldError, FieldErrors, UseFormRegister, UseFormSetValue } from "react-hook-form"
import { Info, Link2, Lock } from "lucide-react"
import { toast } from "sonner"
import { getTransformationOutputsAPI } from "@/feature/rawMaterialTransformation/api/transformationConfiguration.api"
import { getUnprocessedRawMaterialsAPI } from "@/feature/rawMaterialTransformation/api/unprocessedRawMaterial.api"
import type { TransformationOutput } from "@/feature/rawMaterialTransformation/schema/transformationOperation.schema"
import type { TransformationFormValues } from "@/feature/rawMaterialTransformation/schema/rawMaterialTransformation.schema"
import { transformationFieldError } from "@/feature/rawMaterialTransformation/util/transformationFieldError"
import { FormField } from "@/shared/component/formField.component"
import { Input } from "@/shared/component/input.component"
import { Select } from "@/shared/component/select.component"

const NEW_OUTPUT = "__new__"
const INGREDIENT_TYPES = ["fruit", "vegetable", "pulp", "other"] as const

type Props = {
    control: Control<TransformationFormValues>
    register: UseFormRegister<TransformationFormValues>
    setValue: UseFormSetValue<TransformationFormValues>
    errors: FieldErrors<TransformationFormValues>
    // En edición: la salida de esta misma transformación no se considera "ya transformada".
    currentTransformationId?: number
}

const outputKey = (code: string) => code.trim().toLowerCase()

// Después de elegir el origen se listan sus salidas: los productos con ruta activa desde ese origen. Al elegir uno
// se llenan código, nombre y (si ya existe en el catálogo) nombre en inglés y tipo; la sección de ruta carga sus
// etapas. "Nueva salida" permite capturar a mano un producto que todavía no tiene ruta.
// Al editar, el código queda fijo: la ruta y su costo se guardan sobre ESTA materia prima procesada; otro código
// crearía otra transformación.
export function TransformationOutputSelect({ control, register, setValue, errors, currentTransformationId }: Readonly<Props>) {
    const { t } = useTranslation()
    const navigate = useNavigate()
    const editing = currentTransformationId != null
    const sourceCode = (useWatch({ control, name: "unprocessedCode" }) ?? "").trim()
    const processedCode = useWatch({ control, name: "processedCode" }) ?? ""
    const outputsQuery = useQuery({
        queryKey: ["transformationOutputs", sourceCode.toLowerCase()],
        queryFn: () => getTransformationOutputsAPI(sourceCode),
        enabled: !!sourceCode && !editing,
        retry: false,
    })
    const outputs = outputsQuery.data ?? []
    // Tipo de materia prima: se hereda del origen (2026-12-03). Solo un origen antiguo sin tipo lo pide aquí.
    const sourceQuery = useQuery({ queryKey: ["unprocessedRawMaterials", "search", sourceCode], queryFn: () => getUnprocessedRawMaterialsAPI({ page: 1, limit: 20, search: sourceCode }),
        enabled: !!sourceCode, retry: false })
    const sourceType = sourceQuery.data?.data.find(row => row.code.toLowerCase() === sourceCode.toLowerCase())?.ingredientType ?? null
    useEffect(() => { if (sourceType) setValue("ingredientType", sourceType, { shouldValidate: true }) }, [sourceType, setValue])
    const [selectedKey, setSelectedKey] = useState("")
    const initialized = useRef(false)
    const previousSource = useRef(sourceCode.toLowerCase())

    // Otro origen tiene otras salidas: la selección anterior deja de aplicar.
    useEffect(() => {
        if (previousSource.current === sourceCode.toLowerCase()) return
        previousSource.current = sourceCode.toLowerCase()
        setSelectedKey("")
        setValue("linkExistingRawMaterial", undefined)
    }, [sourceCode, setValue])

    // Primera carga: en edición se ubica la salida guardada; si no tiene parámetros, es "Nueva salida".
    useEffect(() => {
        if (initialized.current || !outputsQuery.data) return
        initialized.current = true
        if (!processedCode) return
        const match = outputsQuery.data.find(output => outputKey(output.targetCode) === outputKey(processedCode))
        setSelectedKey(match ? outputKey(match.targetCode) : NEW_OUTPUT)
    }, [outputsQuery.data, processedCode])

    const selected = outputs.find(output => outputKey(output.targetCode) === selectedKey) ?? null
    const catalog = selected?.catalog ?? null
    const error = (field: keyof TransformationFormValues) => transformationFieldError(t, errors[field] as FieldError | undefined)

    const choose = (key: string) => {
        if (key === NEW_OUTPUT) {
            setSelectedKey(NEW_OUTPUT)
            setValue("linkExistingRawMaterial", undefined)
            return
        }
        const output = outputs.find(row => outputKey(row.targetCode) === key)
        if (!output) return
        // Cada materia prima procesada tiene como máximo una transformación: se abre la existente.
        if (output.transformationId != null && output.transformationId !== currentTransformationId) {
            toast.info(t("rawMaterialTransformation.form.outputOpenExisting", { code: output.targetCode }))
            navigate(`/admin/raw-material-transformations/${output.transformationId}/edit`)
            return
        }
        setSelectedKey(key)
        apply(output)
    }

    const apply = (output: TransformationOutput) => {
        const options = { shouldDirty: true, shouldValidate: true }
        setValue("processedCode", output.catalog?.code ?? output.targetCode, options)
        setValue("processedName", output.catalog?.displayName ?? output.targetName, options)
        if (output.catalog) {
            setValue("processedNameEn", output.catalog.displayNameEn ?? "", options)
            if (!sourceType) setValue("ingredientType", output.catalog.ingredientType, options)
        }
        // Solo al crear: vincular el registro del catálogo que aún no tiene transformación.
        setValue("linkExistingRawMaterial", output.catalog && currentTransformationId == null ? true : undefined)
    }

    const label = (output: TransformationOutput) => {
        const states = output.targetStates.map(state => t(`transformationOperation.states.${state}`)).join(", ")
        const suffix = output.transformationId != null && output.transformationId !== currentTransformationId ? ` — ${t("rawMaterialTransformation.form.outputHasTransformation")}` : ""
        return `${output.targetCode} · ${output.targetName} (${states})${suffix}`
    }

    if (!sourceCode && !editing) {
        return <p className="mb-5 text-sm text-ink-600 md:col-span-2">{t("rawMaterialTransformation.form.outputChooseSourceFirst")}</p>
    }

    const manual = selectedKey === NEW_OUTPUT
    // Al editar: código fijo; nombre, inglés y tipo se pueden corregir (actualizan la MP procesada al guardar).
    const codeReadOnly = editing || !manual
    const namesReadOnly = !editing && !!catalog
    return (
        <>
            {!editing && <div className="md:col-span-2">
                <FormField label={t("rawMaterialTransformation.form.outputProduct")} htmlFor="outputProduct" error={!manual && !selected ? error("processedCode") : undefined} required>
                    <Select id="outputProduct" value={selectedKey} onChange={event => choose(event.target.value)} hasError={!manual && !selected && !!errors.processedCode}>
                        <option value="" disabled>{outputsQuery.isLoading ? t("common.loading") : t("rawMaterialTransformation.form.outputPlaceholder")}</option>
                        {outputs.map(output => <option key={output.targetCode} value={outputKey(output.targetCode)}>{label(output)}</option>)}
                        <option value={NEW_OUTPUT}>{t("rawMaterialTransformation.form.outputNew")}</option>
                    </Select>
                </FormField>
                {outputsQuery.isError && <p role="alert" className="-mt-3 mb-5 text-sm text-danger">{t("common.loadError")}</p>}
                {!outputsQuery.isLoading && outputs.length === 0 && !outputsQuery.isError && (
                    <p className="-mt-3 mb-5 text-sm text-ink-600">{t("rawMaterialTransformation.form.outputNoneForSource")}</p>
                )}
                {selected && (
                    <div className="mb-5 rounded-control border border-line bg-canvas p-3 text-sm text-ink-900" data-testid="output-details">
                        <p>{t("rawMaterialTransformation.form.outputConfigurations", { names: selected.configurations.map(row => row.displayName).join(", ") })}</p>
                        {catalog && (
                            <p className="mt-2 flex gap-2 text-ink-600">
                                {currentTransformationId == null
                                    ? <><Link2 size={16} className="mt-0.5 shrink-0" aria-hidden="true" />{t("rawMaterialTransformation.form.outputLinkNotice", { code: catalog.code })}</>
                                    : <><Info size={16} className="mt-0.5 shrink-0" aria-hidden="true" />{t("rawMaterialTransformation.form.outputFromCatalog")}</>}
                            </p>
                        )}
                    </div>
                )}
            </div>}

            {(editing || manual || selected) && <>
                <FormField label={t("rawMaterialTransformation.form.processedCode")} htmlFor="processedCode" error={error("processedCode")} required>
                    <Input id="processedCode" readOnly={codeReadOnly} aria-readonly={codeReadOnly} hasError={!!errors.processedCode} {...register("processedCode")} />
                    {editing && <p className="mt-1.5 flex items-center gap-1.5 text-xs text-ink-600"><Lock size={12} aria-hidden="true" />{t("rawMaterialTransformation.form.codeLocked")}</p>}
                </FormField>
                <FormField label={t("rawMaterialTransformation.form.processedName")} htmlFor="processedName" error={error("processedName")} required>
                    <Input id="processedName" readOnly={namesReadOnly} aria-readonly={namesReadOnly} hasError={!!errors.processedName} {...register("processedName")} />
                </FormField>
                {/* Si la salida ya existe en el catálogo, nombre en inglés y tipo se toman de ahí. */}
                <FormField label={t("rawMaterialTransformation.form.processedNameEn")} htmlFor="processedNameEn" error={error("processedNameEn")}>
                    <Input id="processedNameEn" readOnly={namesReadOnly} aria-readonly={namesReadOnly} hasError={!!errors.processedNameEn} {...register("processedNameEn")} />
                </FormField>
                <FormField label={t("rawMaterialTransformation.form.ingredientType")} htmlFor="ingredientType" error={error("ingredientType")} required>
                    {sourceType
                        ? <><Input id="ingredientType" readOnly aria-readonly="true" value={t(`rawMaterial.form.ingredientTypeOptions.${sourceType}`)} />
                            <p className="mt-1.5 flex items-center gap-1.5 text-xs text-ink-600"><Lock size={12} aria-hidden="true" />{t("rawMaterialTransformation.form.typeFromSource")}</p></>
                        : catalog
                        ? <Input id="ingredientType" readOnly aria-readonly="true" value={t(`rawMaterial.form.ingredientTypeOptions.${catalog.ingredientType}`)} />
                        : <Select id="ingredientType" hasError={!!errors.ingredientType} {...register("ingredientType")}>
                            <option value="" disabled>{t("common.selectPlaceholder")}</option>
                            {INGREDIENT_TYPES.map(type => <option key={type} value={type}>{t(`rawMaterial.form.ingredientTypeOptions.${type}`)}</option>)}
                        </Select>}
                </FormField>
            </>}
        </>
    )
}
