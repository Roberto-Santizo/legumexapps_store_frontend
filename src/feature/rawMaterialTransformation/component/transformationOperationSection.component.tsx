import { useConfirm } from "@/shared/hook/useConfirm"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { useQuery } from "@tanstack/react-query"
import { useTranslation } from "react-i18next"
import { Link } from "react-router-dom"
import { useWatch } from "react-hook-form"
import type { Control, UseFormGetValues, UseFormSetValue } from "react-hook-form"
import { getOperationOptionsAPI } from "@/feature/rawMaterialTransformation/api/transformationConfiguration.api"
import { OPERATION_STAGES, conversionFollowsYield, conversionIsDerived } from "@/feature/rawMaterialTransformation/schema/transformationOperation.schema"
import type { OperationSnapshot } from "@/feature/rawMaterialTransformation/schema/transformationOperation.schema"
import type { TransformationFormValues } from "@/feature/rawMaterialTransformation/schema/rawMaterialTransformation.schema"
import { matchingOperationConfigurations, operationFromLines, operationLineChoices, operationLinesFromSaved, stagesMissingCapacity } from "@/feature/rawMaterialTransformation/util/transformationOperation"
import type { OperationLineChoice, OperationLineDraft } from "@/feature/rawMaterialTransformation/util/transformationOperation"
import { LINE_CAPACITIES_PATH, OPERATION_SETTINGS_PATH } from "@/feature/rawMaterialTransformation/constant/transformationOperation.constant"
import { templateHourlyCost } from "@/feature/rawMaterialTransformation/util/operationStagePreview"
import { OperationSummary } from "@/feature/rawMaterialTransformation/component/operationSummary.component"
import { usePermission } from "@/shared/auth/usePermission"
import { Card } from "@/shared/component/card.component"
import { Select } from "@/shared/component/select.component"
import { Button } from "@/shared/component/button.component"
import { numberLocale } from "@/shared/format/number"

type Props = { control: Control<TransformationFormValues>; setValue: UseFormSetValue<TransformationFormValues>;
    getValues: UseFormGetValues<TransformationFormValues>; clearManualLabor: () => void;
    snapshot?: OperationSnapshot | null; savedSnapshot?: OperationSnapshot | null; isCalculating: boolean; error?: string | null }

export function TransformationOperationSection({ control, setValue, getValues, clearManualLabor, snapshot, savedSnapshot, isCalculating, error }: Readonly<Props>) {
    const { t, i18n } = useTranslation()
    const confirm = useConfirm()
    const { hasPermission } = usePermission()
    const sourceCode = (useWatch({ control, name: "unprocessedCode" }) ?? "").trim()
    const targetCode = (useWatch({ control, name: "processedCode" }) ?? "").trim()
    const operation = useWatch({ control, name: "operation" })
    const costs = useWatch({ control, name: "costs" })
    const yieldPercentage = useWatch({ control, name: "yieldPercentage" })
    const hasProduct = !!sourceCode && !!targetCode
    const identity = `${sourceCode.toLowerCase()}|${targetCode.toLowerCase()}`
    const options = useQuery({ queryKey: ["operationOptions", "product", sourceCode.toLowerCase(), targetCode.toLowerCase()],
        queryFn: () => getOperationOptionsAPI({ sourceCode, targetCode }), enabled: hasProduct, retry: false })
    const choices = useMemo(() => options.data && hasProduct ? operationLineChoices(options.data, sourceCode, targetCode) : [], [options.data, hasProduct, sourceCode, targetCode])
    const missingCapacity = useMemo(() => options.data && hasProduct ? stagesMissingCapacity(options.data, sourceCode, targetCode) : [], [options.data, hasProduct, sourceCode, targetCode])
    // Rutas = fuente única de las etapas (2026-12-03): la transformación usa TODAS las etapas de la ruta elegida, en
    // orden; no se quitan ni se agregan líneas aquí. Con una sola ruta se elige sola; con varias, se elige cuál.
    const routes = useMemo(() => options.data && hasProduct ? matchingOperationConfigurations(options.data, sourceCode, targetCode) : [], [options.data, hasProduct, sourceCode, targetCode])
    const [chosenRoute, setChosenRoute] = useState<number | null>(operation?.configurationId ?? null)
    const routeId = chosenRoute ?? (routes.length === 1 ? routes[0].id : null)
    const routeRows = (id: number | null, from: OperationLineChoice[] = choices): OperationLineDraft[] => id == null ? []
        : OPERATION_STAGES.flatMap(stage => from.filter(choice => choice.configuration.id === id && choice.parameter.stage === stage).map(choice => ({ id: `route-${choice.key}`, stage, key: choice.key })))
    // Una etapa sin rendimiento por línea dejaría el costo incompleto: la ruta no se puede usar hasta completarlo.
    const routeMissing = missingCapacity.filter(item => routeId != null && item.key.startsWith(`${routeId}:`))
    const historical = useRef(operation?.mode === "saved" ? operation : null)
    const currentVersions = useRef(false)
    const edited = useRef(false)
    const initializedProduct = useRef(operation ? `${operation.sourceCode.toLowerCase()}|${operation.targetCode.toLowerCase()}` : null)
    const [rows, setRows] = useState<OperationLineDraft[]>(() => operation ? operationLinesFromSaved(operation) : routeRows(routeId))
    const changedIdentity = operation && (operation.sourceCode.toLowerCase() !== sourceCode.toLowerCase() || operation.targetCode.toLowerCase() !== targetCode.toLowerCase())
    const amount = (value: number) => value.toLocaleString(numberLocale(i18n.language), { maximumFractionDigits: 4 })
    // % que usa la etapa: materia prima -> el Rendimiento de este formulario; estado de salida -> 100 %.
    const conversionText = (stage: { inputState: OperationSnapshot["stages"][number]["inputState"]; conversionPercentage?: number }, targetState?: OperationSnapshot["configuration"]["targetState"]) => {
        if (conversionFollowsYield(stage.inputState)) return typeof yieldPercentage === "number" && Number.isFinite(yieldPercentage)
            ? t("transformationOperation.conversionYieldLabel", { value: amount(yieldPercentage) }) : t("transformationOperation.conversionFromYield")
        if (targetState && conversionIsDerived(stage.inputState, targetState)) return "100%"
        return stage.conversionPercentage !== undefined ? `${amount(stage.conversionPercentage)}%` : "—"
    }

    const applyRows = useCallback(async (nextRows: OperationLineDraft[], automatic = false, refreshVersions = false) => {
        if (!hasProduct) { setRows(nextRows); setValue("operation", null, { shouldDirty: true }); return }
        const saved = !refreshVersions && !currentVersions.current ? historical.current : null
        const next = operationFromLines(nextRows, choices, options.data ?? { configurations: [], templates: [], rate: null }, saved)
        if (next && costs?.some(cost => cost.category === "direct_labor" && cost.amount > 0)) {
            if (automatic || !await confirm({ title: t("common.confirmTitle"), message: t("transformationOperation.replaceManualLabor") })) return
        }
        if (next?.mode === "current" && historical.current && !currentVersions.current) {
            if (automatic || !await confirm({ title: t("common.confirmTitle"), message: t("transformationOperation.refreshSelectedLines") })) return
            currentVersions.current = true
        }
        if (refreshVersions) currentVersions.current = true
        if (next && (next.sourceCode.toLowerCase() !== getValues("unprocessedCode").trim().toLowerCase() || next.targetCode.toLowerCase() !== getValues("processedCode").trim().toLowerCase())) return
        if (next && costs?.some(cost => cost.category === "direct_labor")) clearManualLabor()
        setRows(nextRows)
        if (JSON.stringify(next) !== JSON.stringify(operation ?? null)) setValue("operation", next, { shouldDirty: !automatic, shouldValidate: true })
        if (next) {
            // Nombre y costo del origen los llena el selector de origen (catálogo de materias primas de origen).
            const configured = choices.find(choice => choice.key === nextRows[0]?.key)?.configuration
            if (!getValues("processedName") && configured) setValue("processedName", configured.targetName, { shouldDirty: true })
        }
    }, [options.data, hasProduct, choices, costs, t, clearManualLabor, operation, setValue, getValues, confirm])

    useEffect(() => {
        if (!options.data || !hasProduct || edited.current || operation) return
        if (initializedProduct.current && initializedProduct.current !== identity) return
        if (routeId == null || routeMissing.length) return
        initializedProduct.current = identity
        applyRows(routeRows(routeId), true)
    // routeRows depende de choices y routeId, ya en la lista.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [options.data, hasProduct, operation, identity, choices, applyRows, routeId, routeMissing.length])

    const chooseRoute = (id: number | null) => {
        setChosenRoute(id)
        edited.current = true
        initializedProduct.current = identity
        const blocked = id != null && missingCapacity.some(item => item.key.startsWith(`${id}:`))
        applyRows(blocked ? [] : routeRows(id))
    }
    // Vuelve a leer la ruta vigente (por si se editó en otra pestaña) y usa todas sus etapas.
    const reloadRoute = async () => {
        const fresh = await options.refetch()
        const freshChoices = fresh.data ? operationLineChoices(fresh.data, sourceCode, targetCode) : choices
        edited.current = true
        initializedProduct.current = identity
        applyRows(routeRows(routeId, freshChoices))
    }
    const createParams = new URLSearchParams({ sourceCode, targetCode, sourceName: getValues("unprocessedName") ?? "", targetName: getValues("processedName") ?? "" })
    const historicalRows = historical.current ? operationLinesFromSaved(historical.current) : []
    return <Card>
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0"><h2 className="text-lg font-semibold text-ink-900">{t("transformationOperation.linesTitle")}</h2><p className="mt-1 text-sm text-ink-600">{t("transformationOperation.linesHint")}</p></div>
            {hasPermission("transformationSettings:view") && <Link to={OPERATION_SETTINGS_PATH} target="_blank" rel="noreferrer" className="py-2 text-sm font-medium underline">{t("transformationOperation.openSettings")}</Link>}
        </div>
        <p className="mb-4 text-sm text-ink-600">{t("transformationOperation.automaticLaborHint")}</p>
        {!operation && <p role="status" className="mb-4 rounded-control border border-info-border bg-info-bg p-3 text-sm text-ink-900">{t(costs?.some(cost => cost.category === "direct_labor" && cost.amount > 0) ? "transformationOperation.legacyLaborNotice" : "transformationOperation.completeLines")}</p>}
        {!hasProduct && <p className="mb-4 text-sm text-ink-600">{t("transformationOperation.chooseProductFirst")}</p>}
        {(changedIdentity || (hasProduct && initializedProduct.current && initializedProduct.current !== identity)) && <p role="alert" className="mb-4 text-sm text-danger">{t("transformationOperation.identityChanged")}</p>}
        {new Set(rows.flatMap(row => { const choice = choices.find(item => item.key === row.key); return choice ? [choice.configuration.targetState] : [] })).size > 1 && <p role="alert" className="mb-4 text-sm text-danger">{t("transformationOperation.incompatibleLines")}</p>}
        {options.isLoading && <p role="status">{t("common.loading")}</p>}
        {options.isError && <p role="alert" className="text-sm text-danger">{t("common.loadError")}</p>}
        {hasProduct && options.data && !options.data.rate && operation?.mode !== "saved" && <p role="alert" className="mb-4 text-sm text-danger">{t("transformationOperation.missingRate")}</p>}
        {missingCapacity.length > 0 && <div role="alert" className="mb-4 rounded-control border border-danger p-3 text-sm text-ink-900">
            <p>{t("lineCapacity.missingInTransformation", { lines: missingCapacity.map(item => `${t(`transformationOperation.stages.${item.stage}`)} · ${item.template.code}`).join(", ") })}</p>
            {hasPermission("transformationSettings:create") && <Link to={`${LINE_CAPACITIES_PATH}?skuCode=${encodeURIComponent(targetCode.toUpperCase())}`} target="_blank" rel="noreferrer" className="mt-1 inline-block py-2 font-medium underline">{t("lineCapacity.open")}</Link>}
        </div>}
        {hasProduct && options.data && routes.length === 0 && <p role="alert" className="mb-4 rounded-control border border-warning-border bg-warning-bg p-3 text-sm text-ink-900">{t("transformationOperation.noRouteForProduct")}</p>}
        {routes.length > 0 && <div className="mb-4">
            <label htmlFor="operation-route" className="mb-1.5 block text-sm font-medium text-ink-900">{t("transformationOperation.routeLabel")}</label>
            {routes.length === 1
                ? <p id="operation-route" className="flex min-h-control items-center rounded-control border border-line bg-canvas px-3 text-sm font-medium text-ink-900">{routes[0].displayName}</p>
                : <Select id="operation-route" value={routeId ?? ""} onChange={event => chooseRoute(event.target.value ? Number(event.target.value) : null)}>
                    <option value="">{t("transformationOperation.selectRoute")}</option>
                    {routes.map(item => <option key={item.id} value={item.id}>{item.displayName} · {t(`transformationOperation.states.${item.targetState}`)}</option>)}
                </Select>}
        </div>}
        {rows.length > 0 && <div className="overflow-x-auto rounded-control border border-line">
            <table className="w-full min-w-[560px] text-left text-sm text-ink-900">
                <thead className="bg-canvas"><tr>{["stage", "template", "capacity", "conversion", "hourlyCost"].map(key => <th key={key} className="p-3 font-medium">{t(`transformationOperation.${key}`)}</th>)}</tr></thead>
                <tbody>{rows.map((row, index) => {
                    const selected = choices.find(choice => choice.key === row.key)
                    const savedIndex = historicalRows.findIndex(item => item.key === row.key)
                    const previous = savedIndex >= 0 ? savedSnapshot?.stages[savedIndex] : undefined
                    const preservePrevious = !!previous && !currentVersions.current
                    const parameter = preservePrevious ? previous : selected?.parameter
                    const template = preservePrevious ? previous : selected?.template
                    const stage = parameter?.stage ?? row.stage
                    return <tr key={row.id} id={`operation-line-${index}`} className="border-t border-line tabular-nums">
                        <td className="p-3 font-medium">{stage ? t(`transformationOperation.stages.${stage}`) : "—"}</td>
                        <td className="p-3">{template ? <>{preservePrevious ? previous.templateCode : selected?.template.code}<span className="block text-xs text-ink-600">{preservePrevious ? previous.templateName : selected?.template.displayName}</span></> : t("transformationOperation.unavailableLine")}</td>
                        <td className="p-3">{parameter ? amount(parameter.capacityLbPerHour) : "—"}</td>
                        <td className="p-3">{parameter ? conversionText(parameter, preservePrevious ? savedSnapshot?.configuration.targetState : selected?.configuration.targetState) : "—"}</td>
                        <td className="p-3">{template ? `Q ${amount(!preservePrevious && selected ? templateHourlyCost(selected.template) : Number(template.hourlyCostGtq))}` : "—"}</td>
                    </tr>
                })}</tbody>
            </table>
        </div>}
        <div className="mt-4 flex flex-wrap gap-3">
            <Button variant="secondary" disabled={!hasProduct || routeId == null} onClick={reloadRoute}>{t("transformationOperation.reloadRoute")}</Button>
            {historical.current && <Button variant="secondary" disabled={!options.data?.rate} onClick={() => applyRows(rows, false, true)}>{t("transformationOperation.useCurrentParameters")}</Button>}
        </div>
        {hasProduct && options.data && <div className="mt-4 space-y-2 text-sm text-ink-600">
            <p>{t("transformationOperation.configureLineHint")}</p>
            {choices.length > 0 && <p>{t("transformationOperation.output.fromRouteHint")}</p>}
            {hasPermission("transformationSettings:create") && <Link to={`${OPERATION_SETTINGS_PATH}/create?${createParams}`} target="_blank" rel="noreferrer" className="inline-block py-2 font-medium underline">{t("transformationOperation.createExternally")}</Link>}
            {[...new Map(rows.flatMap(row => { const choice = choices.find(item => item.key === row.key); return choice ? [[choice.configuration.id, choice.configuration] as const] : [] })).values()].map(configuration => hasPermission("transformationSettings:edit") && <Link key={configuration.id} to={`${OPERATION_SETTINGS_PATH}/${configuration.id}/edit`} target="_blank" rel="noreferrer" className="block py-2 font-medium underline">{t("transformationOperation.updateVariables")} · {configuration.displayName}</Link>)}
        </div>}
        <div className="mt-5 space-y-4">
            {operation?.mode === "saved" && <p className="text-sm text-ink-600">{t("transformationOperation.frozenHint")}</p>}
            {isCalculating && <p role="status" className="text-sm text-ink-600">{t("transformationOperation.calculating")}</p>}
            {error && <p role="alert" className="text-sm text-danger">{error}</p>}
            {snapshot && !isCalculating && <OperationSummary snapshot={snapshot} />}
            {savedSnapshot && operation?.mode === "current" && <details className="rounded-control border border-line p-3"><summary className="cursor-pointer text-sm font-medium text-ink-900">{t("transformationOperation.previousParameters")}</summary><div className="mt-3"><OperationSummary snapshot={savedSnapshot} /></div></details>}
        </div>
    </Card>
}
