import { useQuery } from "@tanstack/react-query"
import { useTranslation } from "react-i18next"
import { Link } from "react-router-dom"
import { Lock } from "lucide-react"
import { getUnprocessedRawMaterialsAPI } from "@/feature/rawMaterialTransformation/api/unprocessedRawMaterial.api"
import type { UnprocessedRawMaterial } from "@/feature/rawMaterialTransformation/schema/unprocessedRawMaterial.schema"
import { UNPROCESSED_RAW_MATERIALS_PATH } from "@/feature/rawMaterialTransformation/constant/unprocessedRawMaterial.constant"
import { useUnprocessedRawMaterialSearch } from "@/feature/rawMaterialTransformation/hook/useUnprocessedRawMaterialSearch"
import { usePermission } from "@/shared/auth/usePermission"
import { SearchableSelect } from "@/shared/component/searchableSelect.component"

type Props = {
    // Código y nombre actuales de la configuración (vacíos al crear).
    code: string
    name: string
    onSelect: (source: UnprocessedRawMaterial) => void
    hasError?: boolean
}

// Origen de los parámetros de producción: se elige del catálogo de Materias primas de origen, igual que
// en la transformación. El nombre no se escribe: sale del catálogo. Si una configuración antigua tiene un
// código que no está en el catálogo, se avisa para elegir uno válido antes de guardar.
export function ConfigurationSourceSelect({ code, name, onSelect, hasError = false }: Readonly<Props>) {
    const { t } = useTranslation()
    const { hasPermission } = usePermission()
    const { input, setInput, search, results, rows, options } = useUnprocessedRawMaterialSearch()
    const trimmed = code.trim()
    // Comprueba que el código guardado siga en el catálogo (misma búsqueda del servidor, coincidencia exacta).
    const saved = useQuery({
        queryKey: ["unprocessedRawMaterials", "search", trimmed],
        queryFn: () => getUnprocessedRawMaterialsAPI({ page: 1, limit: 20, search: trimmed }),
        enabled: trimmed !== "",
        retry: false,
    })
    const missing = trimmed !== "" && saved.isSuccess && !(saved.data?.data ?? []).some(row => row.code.toLowerCase() === trimmed.toLowerCase())
    const value = trimmed ? { value: -1, label: name ? `${trimmed} · ${name}` : trimmed } : null

    return <div className="space-y-2">
        <SearchableSelect
            inputId="config-sourceCode"
            aria-label={t("rawMaterialTransformation.form.sourceSearch")}
            placeholder={t("rawMaterialTransformation.form.sourceSearch")}
            options={options}
            value={value}
            inputValue={input}
            onInputChange={(next, meta) => { if (meta.action === "input-change") setInput(next) }}
            onChange={option => {
                const row = rows.find(candidate => candidate.id === option?.value)
                if (row) onSelect(row)
            }}
            filterOption={null}
            isLoading={results.isFetching}
            noOptionsMessage={() => t(search ? "rawMaterialTransformation.form.sourceNotFound" : "rawMaterialTransformation.form.sourceEmpty")}
            hasError={hasError || missing}
        />
        {results.isError && <p role="alert" className="text-sm text-danger">{t("common.loadError")}</p>}
        {missing
            ? <p role="alert" className="rounded-control border border-danger-border bg-danger-bg p-3 text-sm text-ink-900">{t("transformationOperation.sourceMissing", { code: trimmed })}</p>
            : <p className="flex items-center gap-1.5 text-xs text-ink-600"><Lock size={12} aria-hidden="true" />{t("transformationOperation.sourceFromCatalog")}</p>}
        {hasPermission("rawMaterialTransformations:create") && <Link to={`${UNPROCESSED_RAW_MATERIALS_PATH}/create`} target="_blank" rel="noreferrer" className="inline-block text-sm font-medium text-brand-700 underline dark:text-brand-300">
            {t("transformationOperation.createSource")}
        </Link>}
    </div>
}
