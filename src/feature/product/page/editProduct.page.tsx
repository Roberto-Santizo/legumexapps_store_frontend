import { showErrorToast } from "@/shared/i18n/showErrorToast"
import { useEffect, useRef, useState } from "react"
import type { ReactNode } from "react"
import { Controller, useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { useIsMutating, useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { Link, useParams, useSearchParams } from "react-router-dom"
import { useTranslation } from "react-i18next"
import { toast } from "sonner"
import { updateProductSchema } from "@/feature/product/schema/product.schema"
import type { ProductResponse, UpdateProductInput } from "@/feature/product/schema/product.schema"
import { PRODUCT_SETUP_STEPS } from "@/feature/product/schema/productSetup.schema"
import type { ProductSetup, ProductSetupStep } from "@/feature/product/schema/productSetup.schema"
import { getProductByIdAPI, getProductSetupAPI, updateProductAPI } from "@/feature/product/api/product.api"
import { ProductForm } from "@/feature/product/component/productForm.component"
import { ProductVariantSection } from "@/feature/product/component/productVariantSection.component"
import { ProductRawMaterialSection } from "@/feature/product/component/productRawMaterialSection.component"
import { ProductIngredientSection } from "@/feature/product/component/productIngredientSection.component"
import { ProductVariantPalletMaterialSection } from "@/feature/product/component/productVariantPalletMaterialSection.component"
import { ProductVariantUnitMaterialSection } from "@/feature/product/component/productVariantUnitMaterialSection.component"
import { ProductVariantIntermediateMaterialSection } from "@/feature/product/component/productVariantIntermediateMaterialSection.component"
import { ProductSetupStepper } from "@/feature/product/component/productSetupStepper.component"
import { ProductSetupIssues } from "@/feature/product/component/productSetupIssues.component"
import { ProductRepackingStep } from "@/feature/product/component/productRepackingStep.component"
import { ProductCompositionTrace, ProductSetupSummary } from "@/feature/product/component/productSetupSummary.component"
import { SupplyRouteChoice } from "@/feature/product/component/supplyRouteChoice.component"
import { PageContainer } from "@/shared/component/pageContainer.component"
import { Card } from "@/shared/component/card.component"
import { Button } from "@/shared/component/button.component"
import { buttonClassName } from "@/shared/utils/buttonClassName"
import { statusPillClassName } from "@/shared/utils/statusPillClassName"

function toFormValues(product: ProductResponse): UpdateProductInput {
    const englishTranslation = product.translations.find((translation) => translation.language === "en")
    return {
        subCategoryId: product.subCategoryId,
        clientId: product.clientId,
        displayName: product.displayName,
        isOrganic: product.isOrganic,
        additionalCostPerUnit: product.additionalCostPerUnit ?? undefined,
        supplyRoute: product.supplyRoute ?? undefined,
        translations: {
            en: { displayName: englishTranslation?.displayName ?? "" },
        },
    }
}

const isStep = (value: string | null): value is ProductSetupStep => !!value && (PRODUCT_SETUP_STEPS as readonly string[]).includes(value)

// Paso siguiente / anterior que aplica a este producto (un PCT se salta el reempaque).
function neighbour(setup: ProductSetup | undefined, current: ProductSetupStep, direction: 1 | -1): ProductSetupStep | null {
    const applicable = PRODUCT_SETUP_STEPS.filter(step => setup?.steps.find(row => row.key === step)?.status !== "not_applicable")
    const index = applicable.indexOf(current)
    return applicable[index + direction] ?? null
}

// Recorrido guiado del producto: un paso a la vez, con la barra de avance arriba. Cada paso reutiliza las
// secciones de siempre; el estado de cada paso lo calcula el backend (GET /products/:id/setup).
export function EditProductPage() {
    const { t } = useTranslation()
    const queryClient = useQueryClient()
    const params = useParams()
    const productId = Number(params.productId)
    const [searchParams, setSearchParams] = useSearchParams()
    const topRef = useRef<HTMLDivElement>(null)
    // Ingredientes es opcional: si el producto no tiene ninguno, primero se pregunta si lleva.
    const [addingIngredients, setAddingIngredients] = useState(false)

    const productQuery = useQuery({
        queryKey: ["product", productId],
        queryFn: () => getProductByIdAPI(productId),
        retry: false,
    })
    const setupQuery = useQuery({ queryKey: ["productSetup", productId], queryFn: () => getProductSetupAPI(productId), retry: false })
    const setup = setupQuery.data

    // Cualquier guardado dentro de un paso (materia prima, SKU, empaque...) recalcula el avance al terminar.
    const mutating = useIsMutating()
    useEffect(() => {
        if (mutating === 0) void queryClient.invalidateQueries({ queryKey: ["productSetup", productId] })
    }, [mutating, productId, queryClient])

    const requested = searchParams.get("step")
    const isDraft = productQuery.data?.data.setupStatus === "draft"
    // Los pasos que no aplican (reempaque en un PCT, receta de un jugo) no se muestran ni se numeran.
    const visibleSteps = (setup?.steps ?? []).filter(row => row.status !== "not_applicable")
    const isVisible = (value: ProductSetupStep) => !setup || visibleSteps.some(row => row.key === value)
    const fallback: ProductSetupStep = isDraft && setup ? setup.currentStep : "product"
    const step: ProductSetupStep = isStep(requested) && isVisible(requested) ? requested : fallback
    function goTo(next: ProductSetupStep) {
        setSearchParams({ step: next })
        topRef.current?.scrollIntoView({ block: "start" })
    }

    const {
        register,
        control,
        handleSubmit,
        reset,
        formState: { errors },
    } = useForm<UpdateProductInput>({
        resolver: zodResolver(updateProductSchema),
    })

    useEffect(() => {
        if (productQuery.data) {
            reset(toFormValues(productQuery.data.data))
        }
    }, [productQuery.data, reset])

    const updateProductMutation = useMutation({
        mutationFn: (formData: UpdateProductInput) => updateProductAPI(productId, formData),
        onSuccess: (data) => {
            queryClient.invalidateQueries({ queryKey: ["products"] })
            queryClient.invalidateQueries({ queryKey: ["product", productId] })
            toast.success(data.message)
            const next = neighbour(setup, "product", 1)
            if (next) goTo(next)
        },
        onError: (error) => showErrorToast(error),
    })

    const onSubmit = handleSubmit((formData) => {
        updateProductMutation.mutate(formData)
    })

    const product = productQuery.data?.data
    const stepState = setup?.steps.find(row => row.key === step)
    const stepNumber = visibleSteps.findIndex(row => row.key === step) + 1
    const previous = neighbour(setup, step, -1)
    const next = neighbour(setup, step, 1)
    const supplyRoute = setup?.supplyRoute ?? product?.supplyRoute ?? undefined

    function body(): ReactNode {
        if (!product) return null
        switch (step) {
            case "product":
                return <form onSubmit={onSubmit} noValidate>
                    <Controller name="supplyRoute" control={control} render={({ field }) => (
                        <SupplyRouteChoice value={field.value} onChange={field.onChange} hasError={!!errors.supplyRoute} />
                    )} />
                    <h3 className="mb-3 font-semibold text-ink-900">{t("productSetup.productData")}</h3>
                    <ProductForm register={register} control={control} errors={errors} currentImageUrl={product.imageUrl} directCostsOnly={Boolean(product.juice)} />
                    <div className="mt-6 flex justify-end border-t border-line pt-5">
                        <Button type="submit" disabled={updateProductMutation.isPending}>
                            {updateProductMutation.isPending ? t("common.saving") : `${t("productSetup.saveAndContinue")} →`}
                        </Button>
                    </div>
                </form>
            case "rawMaterials":
                if (product.juice) return <><Link className="font-medium underline" to={`/admin/juices/${product.juice.id}/edit`}>{t("juice.manageVolumeRecipe")}</Link><p>{t("juice.sharedCatalogHelp")}</p></>
                return <>
                    {supplyRoute === "direct" && <p className="mb-4 text-sm text-ink-600">{t("productSetup.rawMaterials.plantOnly")}</p>}
                    {supplyRoute === "warehouse" && <p className="mb-4 text-sm text-ink-600">{t("productSetup.rawMaterials.warehouseMix")}</p>}
                    <ProductRawMaterialSection productId={productId} origin={supplyRoute === "direct" ? "plant" : undefined} />
                    {setup && setup.rawMaterials.some(row => row.isActive) && <div className="mt-6">
                        <h3 className="mb-2 font-semibold text-ink-900">{t("productSetup.trace.title")}</h3>
                        <ProductCompositionTrace setup={setup} />
                    </div>}
                </>
            case "ingredients":
                if (product.juice) return <p>{t("juice.sharedCatalogHelp")}</p>
                if (setup && setup.ingredientCount === 0 && !addingIngredients) return <div className="rounded-action border border-line bg-canvas p-5">
                    <p className="font-semibold text-ink-900">{t("productSetup.ingredients.question")}</p>
                    <p className="mt-1 mb-4 text-sm text-ink-600">{t("productSetup.ingredients.hint")}</p>
                    <div className="flex flex-wrap gap-3">
                        {next && <Button type="button" id="ingredients-none" onClick={() => goTo(next)}>{t("productSetup.ingredients.none")} →</Button>}
                        <Button type="button" variant="secondary" id="ingredients-add" onClick={() => setAddingIngredients(true)}>{t("productSetup.ingredients.add")}</Button>
                    </div>
                </div>
                return <ProductIngredientSection productId={productId} />
            case "presentation":
                return <ProductVariantSection productId={productId} defaultFulfillmentRoute={product.supplyRoute ?? undefined} />
            case "packaging":
                return <div className="space-y-8">
                    <section><h3 className="mb-3 font-semibold text-ink-900">{t("productVariantUnitMaterial.list.title")}</h3><ProductVariantUnitMaterialSection productId={productId} /></section>
                    <section><h3 className="mb-3 font-semibold text-ink-900">{t("productVariantIntermediateMaterial.list.title")}</h3><ProductVariantIntermediateMaterialSection productId={productId} /></section>
                    <section><h3 className="mb-3 font-semibold text-ink-900">{t("productVariantPalletMaterial.list.title")}</h3><ProductVariantPalletMaterialSection productId={productId} /></section>
                </div>
            case "repacking":
                return setup ? <ProductRepackingStep setup={setup} /> : null
            case "summary":
                return setup ? <ProductSetupSummary setup={setup} /> : null
        }
    }

    return (
        <PageContainer className="max-w-6xl">
            <div ref={topRef} className="mb-6 flex scroll-mt-24 flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                    <h1 className="text-2xl font-semibold text-ink-900">{product?.displayName ?? t("product.edit.title")}</h1>
                    {product && <span className={`mt-2 ${statusPillClassName(isDraft ? "warning" : "success")}`}>{t(isDraft ? "productSetup.draft" : "productSetup.completeBadge")}</span>}
                </div>
                <Link to="/admin/products" className={buttonClassName("secondary")}>
                    {t("common.back")}
                </Link>
            </div>

            {(productQuery.isLoading || setupQuery.isLoading) && <p className="text-ink-600">{t("common.loading")}</p>}
            {(productQuery.isError || setupQuery.isError) && <p role="alert" className="text-danger">{t("common.loadError")}</p>}

            {product && setup && <ProductSetupStepper steps={visibleSteps} current={step} onSelect={goTo}>
                <Card>
                    <header className="mb-6 border-b border-line pb-5">
                        <p className="text-xs font-semibold uppercase tracking-wide text-focus">{t("productSetup.progress", { number: stepNumber, total: visibleSteps.length })}</p>
                        <h2 className="mt-1 text-xl font-semibold text-ink-900">{t(`productSetup.steps.${step}`)}</h2>
                        <p className="mt-1 max-w-2xl text-sm text-ink-600">{t(`productSetup.descriptions.${step}`)}</p>
                    </header>
                    {step !== "summary" && stepState && stepState.issues.length > 0 && <div role="status" className="mb-5 rounded-lg border border-warning-border bg-warning-bg p-3">
                        <p className="mb-1 text-sm font-medium">{t("productSetup.missingInStep")}</p>
                        <ProductSetupIssues issues={stepState.issues} />
                    </div>}
                    {body()}
                    <div className="mt-8 flex flex-wrap justify-between gap-3 border-t border-line pt-5">
                        {previous ? <Button type="button" variant="secondary" onClick={() => goTo(previous)}>← {t(`productSetup.steps.${previous}`)}</Button> : <span />}
                        {next && step !== "product" && <Button type="button" onClick={() => goTo(next)}>{t(`productSetup.steps.${next}`)} →</Button>}
                    </div>
                </Card>
            </ProductSetupStepper>}
        </PageContainer>
    )
}
