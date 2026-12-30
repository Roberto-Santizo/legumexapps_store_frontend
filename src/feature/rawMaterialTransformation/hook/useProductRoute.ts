import { useEffect, useRef, useState } from "react"
import { useQuery } from "@tanstack/react-query"
import { useWatch } from "react-hook-form"
import type { Control, UseFormSetValue } from "react-hook-form"
import { getOperationOptionsAPI } from "@/feature/rawMaterialTransformation/api/transformationConfiguration.api"
import type { TransformationFormValues } from "@/feature/rawMaterialTransformation/schema/rawMaterialTransformation.schema"
import { productRoute, routeReference, routeStagesOf } from "@/feature/rawMaterialTransformation/util/transformationOperation"

const LOOKUP_DEBOUNCE_MS = 400

type Options = {
    // Al editar un costo con etapas guardadas, esas etapas se conservan: son las que usa el costo (de la ruta solo se
    // toma su revisión para actualizarla). Un registro sin etapas toma las de la ruta.
    keepStages: boolean
    // Ruta del costo guardado: se prefiere si sigue activa.
    preferredRouteId?: number
}

// Ruta del producto de salida (una por producto, 2026-12-29): se busca por su código. Al encontrarla, el formulario
// toma su revisión (para actualizarla en vez de crear otra), sus etapas y su estado de salida. `ready` indica que la
// búsqueda del código actual ya terminó: antes, la vista previa y el guardado podrían crear una ruta repetida.
export function useProductRoute(control: Control<TransformationFormValues>, setValue: UseFormSetValue<TransformationFormValues>, { keepStages, preferredRouteId }: Options) {
    const processedCode = (useWatch({ control, name: "processedCode" }) ?? "").trim()
    const currentKey = processedCode.toLowerCase()
    const [lookupCode, setLookupCode] = useState(processedCode)
    useEffect(() => {
        const timer = setTimeout(() => setLookupCode(processedCode), LOOKUP_DEBOUNCE_MS)
        return () => clearTimeout(timer)
    }, [processedCode])
    const lookupKey = lookupCode.toLowerCase()
    const options = useQuery({ queryKey: ["operationOptions", "product", lookupKey], queryFn: () => getOperationOptionsAPI({ targetCode: lookupCode }),
        enabled: lookupKey !== "", retry: false })
    const found = options.data && lookupKey === currentKey ? productRoute(options.data.configurations, preferredRouteId) : undefined
    // Código cuya ruta (id y revisión) tiene el formulario; null mientras se busca la del código actual.
    const [appliedKey, setAppliedKey] = useState<string | null>(null)
    // Producto cuyas etapas cargó el formulario: volver al mismo código no borra lo que el usuario cambió.
    const stagesKey = useRef<string | null>(null)

    useEffect(() => {
        if (found === undefined || appliedKey === lookupKey) return
        setAppliedKey(lookupKey)
        setValue("route", found ? routeReference(found) : undefined)
        // Un producto sin ruta conserva las etapas que ya tenga el formulario (corregir el código no las borra).
        if (keepStages || !found || stagesKey.current === lookupKey) return
        stagesKey.current = lookupKey
        setValue("stages", routeStagesOf(found))
        setValue("targetState", found.targetState, { shouldValidate: true })
    }, [found, appliedKey, lookupKey, keepStages, setValue])

    // Otro código: la ruta anterior deja de aplicar en cuanto cambia, y hay que volver a buscar la del código nuevo
    // (aunque se regrese al anterior antes de que termine la espera).
    useEffect(() => {
        if (appliedKey === null || appliedKey === currentKey) return
        setAppliedKey(null)
        setValue("route", undefined)
    }, [appliedKey, currentKey, setValue])

    return { options, route: found ?? null, ready: currentKey !== "" && appliedKey === currentKey }
}
export type ProductRouteState = ReturnType<typeof useProductRoute>
