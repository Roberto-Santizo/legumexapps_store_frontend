import { useUnsavedChangesWarning } from "@/shared/hook/useUnsavedChangesWarning"
import { useForm, useWatch } from "react-hook-form"
import type { FieldError } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { Link, useNavigate, useParams } from "react-router-dom"
import { useTranslation } from "react-i18next"
import { AlertTriangle } from "lucide-react"
import { toast } from "sonner"
import {
    createUnprocessedRawMaterialAPI,
    getUnprocessedRawMaterialAPI,
    updateUnprocessedRawMaterialAPI,
} from "@/feature/rawMaterialTransformation/api/unprocessedRawMaterial.api"
import { SOURCE_INGREDIENT_TYPES, unprocessedRawMaterialFormSchema } from "@/feature/rawMaterialTransformation/schema/unprocessedRawMaterial.schema"
import { Select } from "@/shared/component/select.component"
import type { UnprocessedRawMaterial, UnprocessedRawMaterialFormValues } from "@/feature/rawMaterialTransformation/schema/unprocessedRawMaterial.schema"
import { UNPROCESSED_RAW_MATERIALS_PATH } from "@/feature/rawMaterialTransformation/constant/unprocessedRawMaterial.constant"
import { UsdInput } from "@/feature/rawMaterialTransformation/component/transformationGeneralSection.component"
import { formatSourceCost } from "@/feature/rawMaterialTransformation/util/formatSourceCost"
import { transformationFieldError } from "@/feature/rawMaterialTransformation/util/transformationFieldError"
import { Button } from "@/shared/component/button.component"
import { Card } from "@/shared/component/card.component"
import { FormField } from "@/shared/component/formField.component"
import { Input } from "@/shared/component/input.component"
import { PageContainer } from "@/shared/component/pageContainer.component"
import { toOptionalNumber } from "@/shared/form/toOptionalNumber"
import { formatDateTime } from "@/shared/format/date"
import { showErrorToast } from "@/shared/i18n/showErrorToast"
import { buttonClassName } from "@/shared/utils/buttonClassName"
import { numberLocale } from "@/shared/format/number"

type FormProps = { source?: UnprocessedRawMaterial; isSaving: boolean; onSubmit: (values: UnprocessedRawMaterialFormValues) => void | Promise<unknown> }

// El código solo se captura al crear: es la llave fija con la que se elige en cada transformación.
export function UnprocessedRawMaterialForm({ source, isSaving, onSubmit }: Readonly<FormProps>) {
    const { t, i18n } = useTranslation()
    const { register, handleSubmit, control, formState } = useForm<UnprocessedRawMaterialFormValues>({
        resolver: zodResolver(unprocessedRawMaterialFormSchema),
        defaultValues: source ? { code: source.code, displayName: source.displayName, costPerPound: source.costPerPound, yieldPercentage: source.yieldPercentage ?? undefined,
            ingredientType: source.ingredientType ?? ("" as UnprocessedRawMaterialFormValues["ingredientType"]) } : { ingredientType: "" as UnprocessedRawMaterialFormValues["ingredientType"] },
    })
    const { errors } = formState
    useUnsavedChangesWarning(formState.isDirty && !isSaving && !formState.isSubmitting && !formState.isSubmitSuccessful)
    const cost = useWatch({ control, name: "costPerPound" })
    const yieldValue = useWatch({ control, name: "yieldPercentage" })
    const costChanged = !!source && Number.isFinite(cost) && cost !== source.costPerPound
    const yieldChanged = !!source && Number.isFinite(yieldValue) && yieldValue !== source.yieldPercentage
    const percent = (value: number | null | undefined) => value == null ? "—" : `${value.toLocaleString(numberLocale(i18n.language), { maximumFractionDigits: 4 })} %`
    const error = (field: keyof UnprocessedRawMaterialFormValues) => transformationFieldError(t, errors[field] as FieldError | undefined)
    return (
        <form onSubmit={event => { void handleSubmit(onSubmit)(event).catch(() => {}) }} noValidate>
            <div className="grid gap-x-6 md:grid-cols-2">
                <FormField label={t("unprocessedRawMaterial.code")} htmlFor="code" error={error("code")} required>
                    <Input id="code" readOnly={!!source} aria-readonly={!!source} hasError={!!errors.code} {...register("code")} />
                    {source && <p className="mt-1.5 text-xs text-ink-600">{t("unprocessedRawMaterial.codeFixed")}</p>}
                </FormField>
                <FormField label={t("unprocessedRawMaterial.name")} htmlFor="displayName" error={error("displayName")} required>
                    <Input id="displayName" hasError={!!errors.displayName} {...register("displayName")} />
                </FormField>
                <FormField label={t("unprocessedRawMaterial.cost")} htmlFor="costPerPound" error={error("costPerPound")} required>
                    <UsdInput id="costPerPound" hasError={!!errors.costPerPound} {...register("costPerPound", { setValueAs: toOptionalNumber })} />
                    {source && <p className="mt-1.5 text-xs text-ink-600">{t("unprocessedRawMaterial.lastUpdated", { date: formatDateTime(source.updatedAt, i18n.language) })}</p>}
                </FormField>
                <FormField label={t("unprocessedRawMaterial.yield")} htmlFor="yieldPercentage" error={error("yieldPercentage")} required>
                    <div className="relative">
                        <Input id="yieldPercentage" type="number" step="any" min="0" max="100" inputMode="decimal" placeholder="45" className="pr-10" hasError={!!errors.yieldPercentage}
                            aria-describedby="yieldPercentageHint" {...register("yieldPercentage", { setValueAs: toOptionalNumber })} />
                        <span className="pointer-events-none absolute inset-y-0 right-4 flex items-center text-ink-600" aria-hidden="true">%</span>
                    </div>
                    <p id="yieldPercentageHint" className="mt-1.5 text-xs text-ink-600">{t("unprocessedRawMaterial.yieldHint")}</p>
                    {source && source.yieldPercentage == null && <p role="alert" className="mt-1.5 text-xs text-danger">{t("unprocessedRawMaterial.yieldMissing")}</p>}
                </FormField>
                {/* Tipo de materia prima: se define una vez aquí y lo heredan sus materias primas procesadas. */}
                <FormField label={t("rawMaterialTransformation.form.ingredientType")} htmlFor="ingredientType" error={error("ingredientType")} required>
                    <Select id="ingredientType" hasError={!!errors.ingredientType} {...register("ingredientType")}>
                        <option value="" disabled>{t("common.selectPlaceholder")}</option>
                        {SOURCE_INGREDIENT_TYPES.map(type => <option key={type} value={type}>{t(`rawMaterial.form.ingredientTypeOptions.${type}`)}</option>)}
                    </Select>
                    <p className="mt-1.5 text-xs text-ink-600">{t("unprocessedRawMaterial.typeHint")}</p>
                    {source && source.ingredientType == null && <p role="alert" className="mt-1.5 text-xs text-danger">{t("unprocessedRawMaterial.typeMissing")}</p>}
                </FormField>
            </div>
            {(costChanged || yieldChanged) && source.transformationCount > 0 && (
                <div role="status" className="mb-5 flex gap-3 rounded-control border border-warning-border bg-warning-bg p-3 text-sm text-ink-900">
                    <AlertTriangle size={18} className="mt-0.5 shrink-0 text-warning" aria-hidden="true" />
                    <div className="space-y-1">
                        {costChanged && <p>{t("unprocessedRawMaterial.costChange", { from: formatSourceCost(source.costPerPound, i18n.language), to: formatSourceCost(cost, i18n.language) })}</p>}
                        {yieldChanged && <p>{t("unprocessedRawMaterial.yieldChange", { from: percent(source.yieldPercentage), to: percent(yieldValue) })}</p>}
                        <p>{t("unprocessedRawMaterial.recalculationWarning", { count: source.transformationCount })}</p>
                    </div>
                </div>
            )}
            <Button type="submit" disabled={isSaving}>{isSaving ? t("common.saving") : t("common.save")}</Button>
        </form>
    )
}

export function EditUnprocessedRawMaterialPage() {
    const { t } = useTranslation()
    const navigate = useNavigate()
    const queryClient = useQueryClient()
    const rawId = useParams().sourceId
    const id = rawId ? Number(rawId) : undefined
    const detail = useQuery({ queryKey: ["unprocessedRawMaterials", "detail", id], queryFn: () => getUnprocessedRawMaterialAPI(id!), enabled: id != null, retry: false })
    const source = detail.data?.data

    const mutation = useMutation({
        mutationFn: (values: UnprocessedRawMaterialFormValues) => source
            ? updateUnprocessedRawMaterialAPI(source.id, { displayName: values.displayName, costPerPound: values.costPerPound, yieldPercentage: values.yieldPercentage, ingredientType: values.ingredientType, expectedUpdatedAt: source.updatedAt })
            : createUnprocessedRawMaterialAPI(values),
        onSuccess: response => {
            if (!response) return
            // Un costo o una recuperación nuevos recalculan transformaciones y el catálogo de materias primas.
            for (const key of ["unprocessedRawMaterials", "rawMaterialTransformations", "rawMaterials", "rawMaterial"]) queryClient.invalidateQueries({ queryKey: [key] })
            toast.success(response.message)
            navigate(UNPROCESSED_RAW_MATERIALS_PATH)
        },
        onError: error => showErrorToast(error),
    })

    return (
        // Mismo ancho que los demás formularios de Producción (parámetros, transformaciones).
        <PageContainer wide>
            <div className="mx-auto max-w-5xl">
            <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <h1 className="text-2xl font-semibold text-ink-900">{t(id != null ? "unprocessedRawMaterial.editTitle" : "unprocessedRawMaterial.createTitle")}</h1>
                <Link to={UNPROCESSED_RAW_MATERIALS_PATH} className={buttonClassName("secondary")}>{t("common.back")}</Link>
            </div>
            <Card>
                {detail.isLoading && <p className="text-ink-600">{t("common.loading")}</p>}
                {detail.isError && <p className="text-danger">{t("common.loadError")}</p>}
                {(id == null || source) && <UnprocessedRawMaterialForm key={source?.updatedAt ?? "new"} source={source} isSaving={mutation.isPending} onSubmit={values => mutation.mutateAsync(values)} />}
            </Card>
            </div>
        </PageContainer>
    )
}
