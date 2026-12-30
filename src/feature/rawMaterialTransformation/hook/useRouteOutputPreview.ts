import { useEffect, useMemo, useState } from "react"
import { useQuery } from "@tanstack/react-query"
import type { Control } from "react-hook-form"
import { useWatch } from "react-hook-form"
import { previewRouteOutputAPI } from "@/feature/rawMaterialTransformation/api/transformationConfiguration.api"
import { toRouteOutputPreviewRequest } from "@/feature/rawMaterialTransformation/schema/rawMaterialTransformation.schema"
import type { RouteOutputRequest, TransformationFormValues } from "@/feature/rawMaterialTransformation/schema/rawMaterialTransformation.schema"

const PREVIEW_DEBOUNCE_MS = 400

// Vista previa de ruta + costo calculada por el servidor con el MISMO camino del guardado (y revertida): el costo que se ve
// es el que se guarda. Se consulta solo cuando los datos son válidos; la clave es un string para no consultar por identidad.
// enabled: la ruta del producto ya se buscó (si no, se crearía una ruta repetida en vez de actualizar la suya).
export function useRouteOutputPreview(control: Control<TransformationFormValues>, enabled: boolean) {
    const values = useWatch({ control })
    const requestKey = useMemo(() => {
        const request = enabled ? toRouteOutputPreviewRequest(values) : null
        return request ? JSON.stringify(request) : null
    }, [values, enabled])
    const [debouncedKey, setDebouncedKey] = useState(requestKey)

    useEffect(() => {
        const timer = setTimeout(() => setDebouncedKey(requestKey), PREVIEW_DEBOUNCE_MS)
        return () => clearTimeout(timer)
    }, [requestKey])

    const query = useQuery({
        queryKey: ["routeOutputPreview", debouncedKey],
        queryFn: () => {
            const request = JSON.parse(debouncedKey!) as RouteOutputRequest
            return previewRouteOutputAPI(request.payload, request.routeId)
        },
        enabled: debouncedKey !== null,
        retry: false,
    })

    const isComplete = requestKey !== null
    return {
        result: isComplete && requestKey === debouncedKey && !query.isFetching && !query.isError ? query.data : undefined,
        isComplete,
        isCalculating: isComplete && (requestKey !== debouncedKey || query.isFetching),
        error: isComplete ? query.error : null,
    }
}
