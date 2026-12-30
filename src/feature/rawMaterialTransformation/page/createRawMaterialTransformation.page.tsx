import { useState } from "react"
import { Link } from "react-router-dom"
import { useTranslation } from "react-i18next"
import type { DefaultValues } from "react-hook-form"
import type { TransformationFormValues } from "@/feature/rawMaterialTransformation/schema/rawMaterialTransformation.schema"
import { TransformationForm } from "@/feature/rawMaterialTransformation/component/transformationForm.component"
import { TransformationPageHeader } from "@/feature/rawMaterialTransformation/component/transformationPageHeader.component"
import { useSaveRouteOutput } from "@/feature/rawMaterialTransformation/hook/useSaveRouteOutput"
import { PageContainer } from "@/shared/component/pageContainer.component"
import { buttonClassName } from "@/shared/utils/buttonClassName"

export function CreateRawMaterialTransformationPage() {
    const { t } = useTranslation()

    // Solo al montar: cambiar el idioma después no debe reiniciar lo que el admin ya escribió.
    const [defaultValues] = useState<DefaultValues<TransformationFormValues>>(() => ({
        unprocessedCode: "",
        unprocessedName: "",
        processedCode: "",
        processedName: "",
        processedNameEn: "",
        ingredientType: "" as TransformationFormValues["ingredientType"],
        targetState: "" as TransformationFormValues["targetState"],
        stages: [],
        freightPerPound: 0,
        // Sin conceptos sugeridos: electricidad ya la trae la plantilla del túnel y la sanitización es CF-002
        // en cada cotización; prellenarlos invitaba a cobrarlos dos veces. Se agregan solo si aplican.
        costs: [],
    }))

    const mutation = useSaveRouteOutput()

    return (
        <PageContainer wide>
            <div className="mx-auto max-w-5xl">
            <TransformationPageHeader
                title={t("rawMaterialTransformation.title")}
                description={t("rawMaterialTransformation.description")}
                actions={<Link to="/admin/raw-material-transformations" className={buttonClassName("secondary")}>{t("common.back")}</Link>}
            />
            <TransformationForm
                defaultValues={defaultValues}
                submitLabel={t("rawMaterialTransformation.form.submitCreate")}
                isSubmitting={mutation.isPending}
                onSubmit={(values) => mutation.mutateAsync(values)}
                cancelTo="/admin/raw-material-transformations"
            />
            </div>
        </PageContainer>
    )
}
