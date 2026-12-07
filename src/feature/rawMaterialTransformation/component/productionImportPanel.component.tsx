import { useRef, useState } from "react"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useTranslation } from "react-i18next"
import { Download, FileCheck, Upload } from "lucide-react"
import { toast } from "sonner"
import { confirmProductionImportAPI, downloadProductionImportTemplateAPI, previewProductionImportAPI } from "@/feature/rawMaterialTransformation/api/productionImport.api"
import type { ProductionImportPreview } from "@/feature/rawMaterialTransformation/schema/productionImport.schema"
import { formatSourceCost } from "@/feature/rawMaterialTransformation/util/formatSourceCost"
import { BulkImportApiError } from "@/shared/api/bulkImport.api"
import { Button } from "@/shared/component/button.component"
import { ImportFilePicker } from "@/shared/component/importFilePicker.component"
import { Table, TableBody, TableContainer, TableHead, TableRow, Td, Th } from "@/shared/component/table.component"
import { downloadBlob } from "@/shared/utils/downloadBlob"
import { isValidImportFile } from "@/shared/utils/importFile"
import { showErrorToast } from "@/shared/i18n/showErrorToast"

const INVALIDATED = ["unprocessedRawMaterials", "lineCapacities", "operationConfigurations", "operationOptions", "rawMaterialTransformations", "rawMaterials", "transformationOutputs"]
const STATS = ["sourcesCreated", "capacitiesCreated", "routes", "linked", "sourcesExisting", "errors"] as const

function StatusBadge({ status }: Readonly<{ status: "created" | "existing" }>) {
    const { t } = useTranslation()
    return <span className={`whitespace-nowrap rounded-full border px-2 py-0.5 text-xs font-semibold ${status === "created" ? "border-brand-200 bg-brand-50 text-brand-800" : "border-line bg-canvas text-ink-600"}`}>{t(`productionImport.status.${status}`)}</span>
}

export function ProductionImportPanel() {
    const { t, i18n } = useTranslation()
    const queryClient = useQueryClient()
    const input = useRef<HTMLInputElement>(null)
    const [file, setFile] = useState<File | null>(null)
    const [preview, setPreview] = useState<ProductionImportPreview | null>(null)
    const [fileError, setFileError] = useState(false)
    const download = useMutation({ mutationFn: downloadProductionImportTemplateAPI, onSuccess: blob => blob && downloadBlob(blob, "carga-produccion.xlsx"), onError: showErrorToast })
    const validate = useMutation({ mutationFn: previewProductionImportAPI, onSuccess: setPreview })
    const confirm = useMutation({
        mutationFn: ({ file, hash }: { file: File; hash: string }) => confirmProductionImportAPI(file, hash),
        onSuccess: result => {
            toast.success(result.message)
            for (const key of INVALIDATED) queryClient.invalidateQueries({ queryKey: [key] })
            setFile(null); setPreview(null); setFileError(false)
            validate.reset(); confirm.reset()
            if (input.current) input.current.value = ""
        },
        onError: () => setPreview(null),
    })
    const busy = validate.isPending || confirm.isPending || download.isPending
    const error = validate.error ?? confirm.error
    const errorRows = error instanceof BulkImportApiError ? error.rowErrors : []
    const hasData = !!preview && (preview.summary.sourcesCreated + preview.summary.capacitiesCreated + preview.summary.routes) > 0
    const canConfirm = !!file && !busy && !!preview && preview.issues.length === 0 && hasData

    function selectFile(next: File | null) {
        setPreview(null); validate.reset(); confirm.reset()
        const invalid = !!next && !isValidImportFile(next)
        setFileError(invalid)
        setFile(invalid ? null : next)
    }

    return <section className="mb-6 space-y-4 rounded-panel border border-line bg-surface p-4 shadow-panel sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div><h2 className="text-base font-semibold text-ink-900">{t("productionImport.uploadTitle")}</h2><p className="mt-1 text-sm text-ink-600">{t("productionImport.uploadHelp")}</p></div>
            <Button variant="secondary" disabled={busy} onClick={() => download.mutate()}><Download size={16} aria-hidden />{t("productionImport.download")}</Button>
        </div>
        <div className="flex flex-col gap-3 md:flex-row md:items-end">
            <div className="min-w-0 flex-1"><ImportFilePicker inputRef={input} file={file} accept=".xlsx" disabled={busy} onFileSelect={selectFile} /></div>
            <Button variant="secondary" disabled={!file || busy} onClick={() => { if (file) { setPreview(null); confirm.reset(); validate.mutate(file) } }}><FileCheck size={16} aria-hidden />{t(validate.isPending ? "productionImport.validating" : "productionImport.validate")}</Button>
        </div>
        {(fileError || error) && <div role="alert" className="rounded-control border border-danger-border bg-danger-bg p-4 text-sm text-danger">
            <p className="font-semibold">{fileError ? t("productionImport.fileError") : error?.message}</p>
            {errorRows.length > 0 && <ul className="mt-2 max-h-64 space-y-2 overflow-y-auto">{errorRows.map((issue, index) => <li key={index}>{issue.sheet} · {t("common.rowLabel", { row: issue.row })} · {issue.field}: {issue.message}</li>)}</ul>}
        </div>}
        {preview && <div className="space-y-4 border-t border-line pt-4">
            <h3 className="font-semibold text-ink-900">{t("productionImport.previewTitle")}</h3>
            <output className="grid grid-cols-2 gap-3 lg:grid-cols-6">{STATS.map(key => <div key={key} className={`rounded-control border p-3 ${key === "errors" && preview.summary.errors ? "border-danger-border bg-danger-bg text-danger" : "border-line bg-canvas text-ink-900"}`}><p className="text-xl font-semibold tabular-nums">{preview.summary[key]}</p><p className="text-xs">{t(`productionImport.stats.${key}`)}</p></div>)}</output>
            {preview.issues.length > 0 && <div role="alert" className="rounded-control border border-danger-border bg-danger-bg p-4">
                <p className="mb-2 text-sm font-semibold text-danger">{t("productionImport.issuesTitle", { count: preview.issues.length })}</p>
                <ul className="max-h-72 space-y-2 overflow-y-auto text-sm text-danger">{preview.issues.map((issue, index) => <li key={index}><strong>{issue.sheet} · {t("common.rowLabel", { row: issue.row })} · {issue.field}</strong>: {issue.message}</li>)}</ul>
            </div>}
            {preview.routes.length > 0 && <div className="space-y-2"><h4 className="text-sm font-semibold text-ink-900">{t("productionImport.routesTitle")}</h4><TableContainer className="max-h-96 overflow-auto"><Table>
                <TableHead className="sticky top-0"><TableRow>{["output", "source", "stages", "costs", "costPerPound"].map(key => <Th key={key}>{t(`productionImport.columns.${key}`)}</Th>)}</TableRow></TableHead>
                <TableBody>{preview.routes.map(route => <TableRow key={route.outputCode}>
                    <Td><span className="block font-semibold">{route.outputCode}</span><span className="block max-w-72 whitespace-normal text-xs">{route.outputName}</span>{route.linked && <span className="mt-1 inline-block rounded-full border border-warning-border bg-warning-bg px-2 py-0.5 text-xs font-semibold text-warning-fg">{t("productionImport.linked")}</span>}</Td>
                    <Td>{route.sourceCode}</Td><Td>{route.stages}</Td><Td>{route.costs}</Td>
                    <Td className="text-right font-semibold tabular-nums">{formatSourceCost(route.costPerPound, i18n.language)}</Td>
                </TableRow>)}</TableBody>
            </Table></TableContainer></div>}
            {(preview.sources.length > 0 || preview.capacities.length > 0) && <div className="grid gap-4 lg:grid-cols-2">
                {preview.sources.length > 0 && <div className="space-y-2"><h4 className="text-sm font-semibold text-ink-900">{t("productionImport.sourcesTitle")}</h4><TableContainer className="max-h-72 overflow-auto"><Table>
                    <TableHead className="sticky top-0"><TableRow><Th>{t("productionImport.columns.source")}</Th><Th>{t("productionImport.columns.status")}</Th></TableRow></TableHead>
                    <TableBody>{preview.sources.map(source => <TableRow key={source.code}><Td><span className="block font-semibold">{source.code}</span><span className="block text-xs">{source.displayName}</span></Td><Td><StatusBadge status={source.status} /></Td></TableRow>)}</TableBody>
                </Table></TableContainer></div>}
                {preview.capacities.length > 0 && <div className="space-y-2"><h4 className="text-sm font-semibold text-ink-900">{t("productionImport.capacitiesTitle")}</h4><TableContainer className="max-h-72 overflow-auto"><Table>
                    <TableHead className="sticky top-0"><TableRow><Th>{t("productionImport.columns.capacity")}</Th><Th>{t("productionImport.columns.lbPerHour")}</Th><Th>{t("productionImport.columns.status")}</Th></TableRow></TableHead>
                    <TableBody>{preview.capacities.map(capacity => <TableRow key={`${capacity.sourceCode}-${capacity.templateCode}-${capacity.stage}`}>
                        <Td><span className="block font-semibold">{capacity.sourceCode} · {capacity.templateCode}</span><span className="block text-xs">{t(`transformationOperation.stages.${capacity.stage}`)}</span></Td>
                        <Td className="text-right tabular-nums">{capacity.capacityLbPerHour.toLocaleString(i18n.language)}</Td><Td><StatusBadge status={capacity.status} /></Td>
                    </TableRow>)}</TableBody>
                </Table></TableContainer></div>}
            </div>}
            <div className="flex flex-col gap-3 rounded-control border border-line bg-canvas p-4 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-sm text-ink-600">{t(preview.issues.length ? "productionImport.fixFirst" : hasData ? "productionImport.confirmHelp" : "productionImport.nothingNew")}</p>
                <Button disabled={!canConfirm} onClick={() => { if (file && preview && canConfirm) confirm.mutate({ file, hash: preview.previewHash }) }}><Upload size={16} aria-hidden />{t(confirm.isPending ? "productionImport.importing" : "productionImport.confirm")}</Button>
            </div>
        </div>}
    </section>
}
