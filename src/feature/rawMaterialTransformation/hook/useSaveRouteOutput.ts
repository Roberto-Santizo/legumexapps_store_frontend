import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useNavigate } from "react-router-dom"
import { toast } from "sonner"
import { saveRouteOutputAPI } from "@/feature/rawMaterialTransformation/api/transformationConfiguration.api"
import { toRouteOutputSaveRequest } from "@/feature/rawMaterialTransformation/schema/rawMaterialTransformation.schema"
import type { TransformationFormValues } from "@/feature/rawMaterialTransformation/schema/rawMaterialTransformation.schema"
import { showErrorToast } from "@/shared/i18n/showErrorToast"

// Lo que cambia al guardar ruta + MP procesada: la transformación, el catálogo de MP y la ruta del producto.
const AFFECTED_QUERIES = [["rawMaterialTransformations"], ["rawMaterials"], ["rawMaterial"], ["operationOptions"], ["transformationOutputs"], ["routeOutputPreview"]]

// Un solo Guardar (2026-12-29): crea o actualiza la ruta del producto y su materia prima procesada juntas.
export function useSaveRouteOutput() {
    const navigate = useNavigate()
    const queryClient = useQueryClient()
    return useMutation({
        mutationFn: (values: TransformationFormValues) => {
            const request = toRouteOutputSaveRequest(values)
            return saveRouteOutputAPI(request.payload, request.routeId)
        },
        onSuccess: (response) => {
            if (!response) return
            for (const queryKey of AFFECTED_QUERIES) void queryClient.invalidateQueries({ queryKey })
            toast.success(response.message)
            navigate(`/admin/raw-material-transformations/${response.data.transformation.id}`)
        },
        onError: (error) => showErrorToast(error),
    })
}
