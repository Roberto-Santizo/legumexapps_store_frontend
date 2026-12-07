import { useState } from "react"
import { useQuery } from "@tanstack/react-query"
import { useTranslation } from "react-i18next"
import { getPresentationsAPI } from "@/feature/presentation/api/presentation.api"
import { CreatableSearchableSelect } from "@/shared/component/creatableSearchableSelect.component"
import type { SearchableSelectOption } from "@/shared/component/searchableSelect.component"
import { CreatePresentationModal } from "@/feature/presentation/component/createPresentationModal.component"

type PresentationSelectProps = {
    inputId?: string
    hasError?: boolean
    value: number | undefined
    onChange: (value: number | undefined) => void
    disabled?: boolean
    disabledPresentationIds?: readonly number[]
}

// Creatable/searchable: si el usuario tipea una presentación que no existe, "Crear '<texto>'"
// abre CreatePresentationModal para pedir el peso neto (obligatorio, ver presentation.schema.ts)
// antes de crearla.
export function PresentationSelect({ inputId, hasError, value, onChange, disabled, disabledPresentationIds = [] }: Readonly<PresentationSelectProps>) {
    const { t } = useTranslation()
    const [pendingDisplayLabel, setPendingDisplayLabel] = useState<string | null>(null)
    const [createdPresentation, setCreatedPresentation] = useState<import("../schema/presentation.schema").PresentationResponse | null>(null)
    const presentationsQuery = useQuery({ queryKey: ["presentations"], queryFn: getPresentationsAPI })
    const rows = presentationsQuery.data?.data ?? []
    const presentations = createdPresentation && !rows.some(row => row.id === createdPresentation.id) ? [...rows, createdPresentation] : rows

    const options: SearchableSelectOption[] = presentations.map((presentation) => ({
        value: presentation.id,
        label: presentation.displayLabel,
    }))

    return (
        <>
            <CreatableSearchableSelect
                inputId={inputId}
                hasError={hasError}
                options={options}
                placeholder={t("common.searchPlaceholder")}
                noOptionsMessage={() => t("common.noOptionsFound")}
                isClearable
                isDisabled={disabled || presentationsQuery.isLoading || presentationsQuery.isError}
                isOptionDisabled={option => disabledPresentationIds.includes(option.value)}
                value={options.find((option) => option.value === value) ?? null}
                onChange={selected => { if (!selected || !disabledPresentationIds.includes(selected.value)) onChange(selected?.value ?? undefined) }}
                onCreateOption={(inputValue) => setPendingDisplayLabel(inputValue)}
            />
            {pendingDisplayLabel !== null && (
                <CreatePresentationModal
                    initialDisplayLabel={pendingDisplayLabel}
                    onClose={() => setPendingDisplayLabel(null)}
                    onCreated={(presentation) => {
                        setCreatedPresentation(presentation)
                        if (!disabledPresentationIds.includes(presentation.id)) onChange(presentation.id)
                        setPendingDisplayLabel(null)
                    }}
                />
            )}
        </>
    )
}
