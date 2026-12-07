import { useQuery } from "@tanstack/react-query"
import { useTranslation } from "react-i18next"
import { getRawMaterialsAPI } from "@/feature/rawMaterial/api/rawMaterial.api"
import { CatalogCreatableSelect } from "@/shared/component/catalogCreatableSelect.component"
import type { CatalogSelectProps } from "@/shared/component/catalogCreatableSelect.component"
import type { SearchableSelectOption } from "@/shared/component/searchableSelect.component"
import { CreateRawMaterialModal } from "@/feature/rawMaterial/component/createRawMaterialModal.component"
import { catalogDisplayName } from "@/shared/utils/catalogDisplayName"

// origin: limita la lista (el recorrido guiado de un PCT solo admite materia prima de planta).
export function RawMaterialSelect({ origin, ...selectProps }: Readonly<CatalogSelectProps & { origin?: "plant" | "imported" }>) {
    const { i18n } = useTranslation()
    const language = i18n.resolvedLanguage ?? i18n.language
    const rawMaterialsQuery = useQuery({ queryKey: ["rawMaterials"], queryFn: getRawMaterialsAPI })
    const rawMaterials = rawMaterialsQuery.data?.data ?? []

    const options: SearchableSelectOption[] = rawMaterials.filter((rawMaterial) => !origin || rawMaterial.origin === origin).map((rawMaterial) => ({
        value: rawMaterial.id,
        label: `${rawMaterial.code} - ${catalogDisplayName(rawMaterial, language)}`,
    }))

    return (
        <CatalogCreatableSelect
            {...selectProps}
            options={options}
            renderCreateModal={(modalProps) => <CreateRawMaterialModal {...modalProps} />}
        />
    )
}
