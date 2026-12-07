import { useEffect, useMemo, useState } from "react"
import { keepPreviousData, useQuery } from "@tanstack/react-query"
import { getUnprocessedRawMaterialsAPI } from "@/feature/rawMaterialTransformation/api/unprocessedRawMaterial.api"

const SEARCH_DEBOUNCE_MS = 300
const SEARCH_LIMIT = 20

// Búsqueda paginada en el servidor del catálogo de materias primas de origen (por código o nombre).
// La comparten el selector de la transformación y el de Rutas de producción.
export function useUnprocessedRawMaterialSearch() {
    const [input, setInput] = useState("")
    const [search, setSearch] = useState("")

    useEffect(() => {
        const timer = setTimeout(() => setSearch(input.trim()), SEARCH_DEBOUNCE_MS)
        return () => clearTimeout(timer)
    }, [input])

    const results = useQuery({
        queryKey: ["unprocessedRawMaterials", "search", search],
        queryFn: () => getUnprocessedRawMaterialsAPI({ page: 1, limit: SEARCH_LIMIT, search }),
        placeholderData: keepPreviousData,
        retry: false,
    })
    const rows = useMemo(() => results.data?.data ?? [], [results.data])
    const options = useMemo(() => rows.map(row => ({ value: row.id, label: `${row.code} · ${row.displayName}` })), [rows])
    return { input, setInput, search, results, rows, options }
}
