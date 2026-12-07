import type { FieldError, FieldErrors, Path, UseFormRegister, UseFormSetValue, UseFormWatch } from "react-hook-form"
import { useTranslation } from "react-i18next"
import { Link } from "react-router-dom"
import { RAW_MATERIAL_ORIGINS } from "@/feature/rawMaterial/constant/rawMaterial.constant"
import type { UpdateRawMaterialInput } from "@/feature/rawMaterial/schema/rawMaterial.schema"
import { getFieldErrorMessage } from "@/shared/i18n/getFieldErrorMessage"
import { FormField } from "@/shared/component/formField.component"
import { RegisteredField } from "@/shared/component/registeredField.component"
import { Select } from "@/shared/component/select.component"
import { toOptionalNumber } from "@/shared/form/toOptionalNumber"
import { TranslationSection } from "@/shared/component/translationSection.component"

type RawMaterialFormProps<T extends UpdateRawMaterialInput> = {
    register: UseFormRegister<T>
    errors: FieldErrors<T>
    watch: UseFormWatch<T>
    setValue: UseFormSetValue<T>
    managedTransformationId?: number
}

export function RawMaterialForm<T extends UpdateRawMaterialInput>({
    register,
    errors,
    watch,
    managedTransformationId,
}: Readonly<RawMaterialFormProps<T>>) {
    const { t } = useTranslation()
    // PCI: solo se captura el costo por libra (2026-12-04), igual que una de planta.
    const isImported = watch("origin" as Path<T>) === "imported"

    return (
        <div>
            <RegisteredField name={"code" as Path<T>} label={t("rawMaterial.form.code")} register={register} errors={errors} required inputProps={{ required: true }} />
            <RegisteredField name={"displayName" as Path<T>} label={t("rawMaterial.form.displayName")} register={register} errors={errors} required />

            <FormField
                label={t("rawMaterial.form.ingredientType")}
                htmlFor="ingredientType"
                error={getFieldErrorMessage(t, errors.ingredientType as FieldError | undefined)}
                required
            >
                <Select
                    id="ingredientType"
                    hasError={!!errors.ingredientType}
                    defaultValue=""
                    {...register("ingredientType" as Path<T>)}
                >
                    <option value="" disabled>
                        {t("common.selectPlaceholder")}
                    </option>
                    <option value="fruit">{t("rawMaterial.form.ingredientTypeOptions.fruit")}</option>
                    <option value="vegetable">{t("rawMaterial.form.ingredientTypeOptions.vegetable")}</option>
                    <option value="pulp">{t("rawMaterial.form.ingredientTypeOptions.pulp")}</option>
                    <option value="other">{t("rawMaterial.form.ingredientTypeOptions.other")}</option>
                </Select>
            </FormField>

            <FormField label={t("rawMaterial.form.origin")} htmlFor="origin" required>
                <Select
                    id="origin"
                    defaultValue="plant"
                    // Una MP que produce Transformación se procesa en planta: no puede pasar a importada.
                    disabled={managedTransformationId !== undefined}
                    {...register("origin" as Path<T>)}
                >
                    {RAW_MATERIAL_ORIGINS.map(origin => <option key={origin} value={origin}>{t(`rawMaterial.form.originOptions.${origin}`)}</option>)}
                </Select>
            </FormField>
            <p className="-mt-3 mb-5 text-sm text-ink-600">{t(isImported ? "rawMaterial.form.originHintImported" : "rawMaterial.form.originHintPlant")}</p>

            <RegisteredField
                name={"costPerUnit" as Path<T>}
                label={t(isImported ? "rawMaterial.form.costPerUnitImported" : "rawMaterial.form.costPerUnit")}
                register={register}
                errors={errors}
                required
                inputProps={{ type: "number", step: "any", readOnly: managedTransformationId !== undefined }}
                registerOptions={{ setValueAs: toOptionalNumber }}
            />
            {managedTransformationId !== undefined && (
                <p className="-mt-3 mb-5 rounded-control border border-info-border bg-info-bg px-3 py-2 text-sm text-ink-900">
                    {t("rawMaterial.form.costManagedByTransformation")}{" "}
                    <Link to={`/admin/raw-material-transformations/${managedTransformationId}`} className="font-medium underline decoration-focus underline-offset-4 hover:text-focus">
                        {t("rawMaterial.form.openTransformation")}
                    </Link>
                </p>
            )}

            <TranslationSection
                register={register}
                errors={errors}
                title={t("rawMaterial.form.translationSectionTitle")}
                hint={t("rawMaterial.form.translationSectionHint")}
                displayNameLabel={t("rawMaterial.form.displayNameEn")}
            />
        </div>
    )
}
