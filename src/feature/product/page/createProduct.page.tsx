import { useUnsavedChangesWarning } from "@/shared/hook/useUnsavedChangesWarning"
import { MissingFieldsNotice } from "@/shared/component/missingFieldsNotice.component"
import { showErrorToast } from "@/shared/i18n/showErrorToast"
import { Controller, useForm, useWatch } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { Link, useNavigate } from "react-router-dom"
import { useTranslation } from "react-i18next"
import { toast } from "sonner"
import { z } from "zod"
import { createProductSchema } from "@/feature/product/schema/product.schema"
import { FULFILLMENT_ROUTES } from "@/feature/product/constant/fulfillmentRoute.constant"
import { PRODUCT_SETUP_STEPS } from "@/feature/product/schema/productSetup.schema"
import { ProductSetupStepper } from "@/feature/product/component/productSetupStepper.component"
import { SupplyRouteChoice } from "@/feature/product/component/supplyRouteChoice.component"
import { createProductAPI } from "@/feature/product/api/product.api"
import { ProductForm } from "@/feature/product/component/productForm.component"
import { ProductPrerequisites } from "@/feature/product/component/productPrerequisites.component"
import { PageContainer } from "@/shared/component/pageContainer.component"
import { Card } from "@/shared/component/card.component"
import { Button } from "@/shared/component/button.component"
import { buttonClassName } from "@/shared/utils/buttonClassName"

// En el recorrido guiado la primera pregunta (¿cómo se obtiene?) es obligatoria.
const createProductStepSchema = createProductSchema.extend({
    supplyRoute: z.enum(FULFILLMENT_ROUTES, { message: "productSetup.supplyRouteRequired" }),
})
// Al elegir PCT el reempaque desaparece del recorrido desde ya (no aplica).
function previewSteps(supplyRoute: string | undefined) {
    return PRODUCT_SETUP_STEPS.filter(key => !(key === "repacking" && supplyRoute === "direct")).map(key => ({ key, status: "pending" as const }))
}

export function CreateProductPage() {
    const { t } = useTranslation()
    const navigate = useNavigate()
    const queryClient = useQueryClient()

    const {
        register,
        control,
        handleSubmit,
        formState,
    } = useForm<z.infer<typeof createProductStepSchema>>({
        resolver: zodResolver(createProductStepSchema),
    })

    const { errors } = formState
    const steps = previewSteps(useWatch({ control, name: "supplyRoute" }))
    const createProductMutation = useMutation({
        mutationFn: createProductAPI,
        onSuccess: (data) => {
            queryClient.invalidateQueries({ queryKey: ["products"] })
            toast.success(data.message)
            // Sigue el recorrido en el paso 2 (materia prima).
            navigate(`/admin/products/${data.data.id}/edit?step=rawMaterials`)
        },
        onError: (error) => {
            showErrorToast(error)
        },
    })

    useUnsavedChangesWarning(formState.isDirty && !createProductMutation.isPending && !formState.isSubmitting && !formState.isSubmitSuccessful)
    const onSubmit = handleSubmit(formData => createProductMutation.mutateAsync(formData))

    return (
        <PageContainer className="max-w-6xl">
            <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <h1 className="text-2xl font-semibold text-ink-900">{t("product.create.title")}</h1>
                <Link to="/admin/products" className={buttonClassName("secondary")}>
                    {t("common.back")}
                </Link>
            </div>

            <ProductPrerequisites />
            <ProductSetupStepper steps={steps} current="product">
                <Card>
                    <header className="mb-6 border-b border-line pb-5">
                        <p className="text-xs font-semibold uppercase tracking-wide text-focus">{t("productSetup.progress", { number: 1, total: steps.length })}</p>
                        <h2 className="mt-1 text-xl font-semibold text-ink-900">{t("productSetup.steps.product")}</h2>
                        <p className="mt-1 max-w-2xl text-sm text-ink-600">{t("productSetup.descriptions.product")}</p>
                    </header>
                    <form onSubmit={event => { void onSubmit(event).catch(() => {}) }} noValidate>
                        <Controller name="supplyRoute" control={control} render={({ field }) => (
                            <SupplyRouteChoice value={field.value} onChange={field.onChange} hasError={!!errors.supplyRoute} />
                        )} />
                        <h3 className="mb-3 font-semibold text-ink-900">{t("productSetup.productData")}</h3>
                        <ProductForm register={register} control={control} errors={errors} />
                        <MissingFieldsNotice errors={errors} labels={Object.fromEntries(["displayName", "subCategoryId", "clientId", "additionalCostPerUnit", "image", "translations"].map(key => [key, t(`product.form.${key}`)]))} show={formState.isSubmitted && Object.keys(errors).length > 0} />
                        <div className="mt-6 flex justify-end border-t border-line pt-5">
                            <Button type="submit" disabled={createProductMutation.isPending}>
                                {createProductMutation.isPending ? t("common.saving") : `${t("productSetup.saveAndContinue")} →`}
                            </Button>
                        </div>
                    </form>
                </Card>
            </ProductSetupStepper>
        </PageContainer>
    )
}
