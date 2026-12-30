import { Link, useParams } from "react-router-dom"
import { useTranslation } from "react-i18next"
import { useQuery } from "@tanstack/react-query"
import type { DefaultValues } from "react-hook-form"
import { getTransformationByIdAPI } from "@/feature/rawMaterialTransformation/api/rawMaterialTransformation.api"
import type { TransformationDetail, TransformationFormValues } from "@/feature/rawMaterialTransformation/schema/rawMaterialTransformation.schema"
import { TransformationForm } from "@/feature/rawMaterialTransformation/component/transformationForm.component"
import { TransformationPageHeader } from "@/feature/rawMaterialTransformation/component/transformationPageHeader.component"
import { useSaveRouteOutput } from "@/feature/rawMaterialTransformation/hook/useSaveRouteOutput"
import { routeStagesOf } from "@/feature/rawMaterialTransformation/util/transformationOperation"
import { PageContainer } from "@/shared/component/pageContainer.component"
import { buttonClassName } from "@/shared/utils/buttonClassName"

// La mano de obra la calcula la ruta: los importes capturados a mano en registros anteriores se reemplazan al guardar.
function toFormValues(detail: TransformationDetail): DefaultValues<TransformationFormValues> {
    const snapshot = detail.operationSnapshot
    return {
        expectedRevision: detail.revision ?? 0,
        stages: snapshot ? routeStagesOf(snapshot) : [],
        targetState: (snapshot?.configuration.targetState ?? "") as TransformationFormValues["targetState"],
        unprocessedCode: detail.unprocessedCode,
        unprocessedName: detail.unprocessedName,
        processedCode: detail.processedCode,
        processedName: detail.processedName,
        processedNameEn: detail.processedNameEn ?? "",
        ingredientType: detail.ingredientType,
        inputCostPerPound: detail.inputCostPerPound,
        freightPerPound: detail.freightPerPound,
        yieldPercentage: detail.yieldPercentage,
        costs: detail.costs.filter(cost => cost.category !== "direct_labor").map((cost) => ({
            category: cost.category,
            conceptName: cost.conceptName,
            amount: cost.amount,
            costBasis: cost.costBasis,
            poundsPerUnit: cost.poundsPerUnit,
        })),
    }
}

export function EditRawMaterialTransformationPage() {
    const { t } = useTranslation()
    const transformationId = Number(useParams().transformationId)

    const detailQuery = useQuery({
        queryKey: ["rawMaterialTransformations", "detail", transformationId],
        queryFn: () => getTransformationByIdAPI(transformationId),
        retry: false,
    })

    const mutation = useSaveRouteOutput()

    const detail = detailQuery.data?.data

    return (
        <PageContainer wide>
            <div className="mx-auto max-w-5xl">
            <TransformationPageHeader
                title={t("rawMaterialTransformation.edit.title")}
                description={detail ? `${detail.unprocessedCode} → ${detail.processedCode}` : undefined}
                actions={<Link to={`/admin/raw-material-transformations/${transformationId}`} className={buttonClassName("secondary")}>{t("common.back")}</Link>}
            />
            {detailQuery.isLoading && <p className="text-ink-600">{t("common.loading")}</p>}
            {detailQuery.isError && <p className="text-danger">{t("common.loadError")}</p>}
            {detail && (
                <TransformationForm
                    key={detail.id}
                    defaultValues={toFormValues(detail)}
                    submitLabel={t("rawMaterialTransformation.form.submitUpdate")}
                    isSubmitting={mutation.isPending}
                    onSubmit={(values) => mutation.mutateAsync(values)}
                    cancelTo={`/admin/raw-material-transformations/${detail.id}`}
                    currentSourceId={detail.unprocessedRawMaterialId}
                    currentTransformationId={detail.id}
                    savedSnapshot={detail.operationSnapshot}
                    hadManualLabor={detail.costs.some(cost => cost.category === "direct_labor")}
                />
            )}
            </div>
        </PageContainer>
    )
}
