import { useRef, useState } from "react"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useTranslation } from "react-i18next"
import { AlertTriangle, Download, FileCheck, Save } from "lucide-react"
import { toast } from "sonner"
import { confirmTransformationsBulkAPI, downloadTransformationsWorkbookAPI, previewTransformationsBulkAPI } from "@/feature/rawMaterialTransformation/api/rawMaterialTransformation.api"
import type { TransformationImportItem, TransformationImportPreview } from "@/feature/rawMaterialTransformation/schema/transformationImport.schema"
import { OPERATION_STAGES } from "@/feature/rawMaterialTransformation/schema/transformationOperation.schema"
import { formatSourceCost } from "@/feature/rawMaterialTransformation/util/formatSourceCost"
import { BulkImportApiError } from "@/shared/api/bulkImport.api"
import { Button } from "@/shared/component/button.component"
import { CollapsibleImportCard, type ImportStepHeading } from "@/shared/component/bulkImportPanel.component"
import { ImportFilePicker } from "@/shared/component/importFilePicker.component"
import { ImportInstructions } from "@/shared/component/importInstructions.component"
import { Table, TableBody, TableContainer, TableHead, TableRow, Td, Th } from "@/shared/component/table.component"
import { downloadBlob } from "@/shared/utils/downloadBlob"
import { isValidImportFile } from "@/shared/utils/importFile"
import { showErrorToast } from "@/shared/i18n/showErrorToast"

const FILENAME = "transformaciones.xlsx"
// Pantallas que muestran rutas, transformaciones, el costo de las materias primas procesadas o las recetas que lo usan.
const INVALIDATED = ["rawMaterialTransformations", "rawMaterials", "rawMaterial", "transformationOutputs", "operationOptions", "routeOutputPreview", "lineCapacities", "unprocessedRawMaterials", "productSetup"]
const NEUTRAL = "border-line bg-canvas text-ink-900"
const BRAND = "border-brand-200 bg-brand-50 text-brand-800"
const WARNING = "border-warning-border bg-warning-bg text-warning-fg"

// Líneas de la ruta agrupadas por etapa, en el orden del proceso: «Recorte: MOD-1REM2A, MOD-1REM2B».
function StageLines({ stages }: Readonly<{ stages: TransformationImportItem["stages"] }>) {
    const { t } = useTranslation()
    return <ul className="space-y-0.5 text-xs">{OPERATION_STAGES.map(stage => {
        const codes = stages.filter(row => row.stage === stage).map(row => row.templateCode)
        return codes.length > 0 && <li key={stage}><span className="text-ink-600">{t(`transformationOperation.stages.${stage}`)}:</span> <span className="font-semibold text-ink-900">{codes.join(", ")}</span></li>
    })}</ul>
}

// Cambio del costo por libra y lo que pasa con la ruta y el producto.
function ItemChange({ item }: Readonly<{ item: TransformationImportItem }>) {
    const { t } = useTranslation()
    const notes: { key: string; tone: string; count?: number }[] = []
    if (item.newRoute) notes.push({ key: "newRoute", tone: BRAND })
    else if (item.routeChanged) notes.push({ key: "routeChanged", tone: NEUTRAL })
    if (item.linked) notes.push({ key: "linked", tone: NEUTRAL })
    if (item.renamed) notes.push({ key: "renamed", tone: NEUTRAL })
    if (item.replacedRoutes > 0) notes.push({ key: "replacedRoutes", tone: WARNING, count: item.replacedRoutes })
    if (item.legacyLabor) notes.push({ key: "legacyLabor", tone: WARNING })
    const percent = item.percent != null && item.before !== item.after ? `${item.percent > 0 ? "+" : ""}${item.percent}%` : null
    return <span className="flex flex-wrap items-center gap-1 text-xs">
        {percent && <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 font-semibold tabular-nums ${item.warning ? WARNING : "border-line bg-canvas text-ink-700"}`}>
            {item.warning && <AlertTriangle size={12} aria-hidden />}{percent}
        </span>}
        {notes.map(note => <span key={note.key} className={`whitespace-nowrap rounded-full border px-2 py-0.5 ${note.tone}`}>{t(`rawMaterialTransformation.bulk.notes.${note.key}`, { count: note.count })}</span>)}
    </span>
}

function ItemsTable({ items }: Readonly<{ items: TransformationImportItem[] }>) {
    const { t, i18n } = useTranslation()
    const cost = (value: number | null) => value == null ? "—" : formatSourceCost(value, i18n.language)
    return <TableContainer className="max-h-[32rem] overflow-auto"><Table>
        <TableHead className="sticky top-0"><TableRow>
            <Th>{t("rawMaterialTransformation.bulk.columns.product")}</Th><Th>{t("rawMaterialTransformation.bulk.columns.source")}</Th>
            <Th>{t("rawMaterialTransformation.bulk.columns.lines")}</Th><Th className="text-right">{t("rawMaterialTransformation.bulk.columns.before")}</Th>
            <Th className="text-right">{t("rawMaterialTransformation.bulk.columns.after")}</Th><Th>{t("rawMaterialTransformation.bulk.columns.change")}</Th>
        </TableRow></TableHead>
        <TableBody>{items.map(item => <TableRow key={item.row}>
            <Td className="whitespace-normal"><span className="block font-semibold">{item.outputCode}</span><span className="block text-xs text-ink-600">{item.outputName}</span></Td>
            <Td className="whitespace-normal">
                <span className="block font-semibold">{item.sourceCode}</span>
                {item.previousSourceCode && <span className="block text-xs text-ink-600">{t("rawMaterialTransformation.bulk.previousSource", { code: item.previousSourceCode })}</span>}
            </Td>
            <Td className="whitespace-normal"><StageLines stages={item.stages} /></Td>
            <Td className="text-right tabular-nums text-ink-600">{cost(item.before)}</Td>
            <Td className="text-right font-semibold tabular-nums">{cost(item.after)}</Td>
            <Td className="whitespace-normal"><ItemChange item={item} /></Td>
        </TableRow>)}</TableBody>
    </Table></TableContainer>
}

// Carga de Transformaciones por Excel: una fila por producto (origen, salida, líneas de cada etapa y flete). Crea y
// actualiza la ruta y la transformación de cada producto; la vista previa muestra el costo por libra antes y después y se
// guarda todo o nada. Con heading se muestra como el paso 3 de la Carga de Producción.
export function TransformationImportPanel({ heading }: Readonly<{ heading?: ImportStepHeading }>) {
    const { t } = useTranslation()
    const queryClient = useQueryClient()
    const input = useRef<HTMLInputElement>(null)
    const [file, setFile] = useState<File | null>(null)
    const [preview, setPreview] = useState<TransformationImportPreview | null>(null)
    const [fileError, setFileError] = useState(false)
    const download = useMutation({ mutationFn: downloadTransformationsWorkbookAPI, onSuccess: blob => blob && downloadBlob(blob, FILENAME), onError: showErrorToast })
    const validate = useMutation({ mutationFn: previewTransformationsBulkAPI, onSuccess: setPreview })
    const confirm = useMutation({
        mutationFn: ({ file, hash }: { file: File; hash: string }) => confirmTransformationsBulkAPI(file, hash),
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
    const changes = preview ? preview.created.length + preview.updated.length : 0
    const canConfirm = !!file && !busy && !!preview?.previewHash && preview.issues.length === 0 && changes > 0

    function selectFile(next: File | null) {
        setPreview(null); validate.reset(); confirm.reset()
        const invalid = !!next && !isValidImportFile(next)
        setFileError(invalid)
        setFile(invalid ? null : next)
    }

    const stats = preview ? [
        { key: "created", value: preview.summary.created, tone: BRAND },
        { key: "updated", value: preview.summary.updated, tone: BRAND },
        { key: "unchanged", value: preview.summary.unchanged, tone: NEUTRAL },
        { key: "skipped", value: preview.summary.skipped, tone: NEUTRAL },
        { key: "newRoutes", value: preview.summary.newRoutes, tone: NEUTRAL },
        { key: "replacedRoutes", value: preview.summary.replacedRoutes, tone: preview.summary.replacedRoutes ? WARNING : NEUTRAL },
        { key: "warnings", value: preview.summary.warnings, tone: preview.summary.warnings ? WARNING : NEUTRAL },
        { key: "errors", value: preview.issues.length, tone: preview.issues.length ? "border-danger-border bg-danger-bg text-danger" : NEUTRAL },
    ] : []
    const card = heading ?? { title: t("rawMaterialTransformation.bulk.title"), subtitle: t("rawMaterialTransformation.bulk.subtitle"), storageKey: "legumex.transformationImport" }

    return <CollapsibleImportCard {...card}>
        <div className="space-y-4">
            <ImportInstructions>{t("rawMaterialTransformation.bulk.description")}</ImportInstructions>
            <div className="flex flex-col gap-3 md:flex-row md:items-end">
                <Button variant="secondary" disabled={busy} onClick={() => download.mutate()} className="shrink-0"><Download size={16} aria-hidden />{t(download.isPending ? "rawMaterialTransformation.bulk.downloading" : "rawMaterialTransformation.bulk.download")}</Button>
                <div className="min-w-0 flex-1"><ImportFilePicker inputRef={input} file={file} accept=".xlsx" disabled={busy} onFileSelect={selectFile} /></div>
                <Button variant="secondary" disabled={!file || busy} onClick={() => { if (file) { setPreview(null); confirm.reset(); validate.mutate(file) } }}><FileCheck size={16} aria-hidden />{t(validate.isPending ? "rawMaterialTransformation.bulk.validating" : "rawMaterialTransformation.bulk.validate")}</Button>
            </div>

            {(fileError || error) && <div role="alert" className="rounded-control border border-danger-border bg-danger-bg p-4 text-sm text-danger">
                <p className="font-semibold">{fileError ? t("rawMaterialTransformation.bulk.fileError") : error?.message || t("errors.server_status", { status: "?" })}</p>
                {errorRows.length > 0 && <ul className="mt-2 max-h-64 space-y-2 overflow-y-auto">{errorRows.map((issue, index) => <li key={index}>{t("common.rowLabel", { row: issue.row })} · {issue.field}: {issue.message}</li>)}</ul>}
            </div>}

            {preview && <div className="space-y-4 border-t border-line pt-4">
                <h3 className="font-semibold text-ink-900">{t("rawMaterialTransformation.bulk.previewTitle", { rows: preview.summary.rows })}</h3>
                <output className="grid grid-cols-2 gap-3 md:grid-cols-4">{stats.map(stat => <div key={stat.key} className={`rounded-control border p-3 ${stat.tone}`}>
                    <p className="text-xl font-semibold tabular-nums">{stat.value}</p><p className="text-xs">{t(`rawMaterialTransformation.bulk.stats.${stat.key}`)}</p>
                </div>)}</output>

                {preview.issues.length > 0 && <div role="alert" className="rounded-control border border-danger-border bg-danger-bg p-4">
                    <p className="mb-2 text-sm font-semibold text-danger">{t("rawMaterialTransformation.bulk.issuesTitle", { count: preview.issues.length })}</p>
                    <ul className="max-h-72 space-y-2 overflow-y-auto text-sm text-danger">{preview.issues.map((issue, index) => <li key={index}><strong>{t("common.rowLabel", { row: issue.row })} · {issue.field}</strong>: {issue.message}</li>)}</ul>
                </div>}

                {preview.skipped.length > 0 && <div role="status" className="rounded-control border border-line bg-canvas p-4 text-sm text-ink-900">
                    <p className="mb-1 font-semibold">{t("rawMaterialTransformation.bulk.skippedTitle", { count: preview.skipped.length })}</p>
                    <p className="mb-2 text-xs text-ink-700">{t("rawMaterialTransformation.bulk.skippedHelp")}</p>
                    <ul className="max-h-48 columns-1 gap-6 overflow-y-auto text-xs sm:columns-2">{preview.skipped.map(entry => <li key={entry.row} className="break-inside-avoid py-0.5">
                        {t("common.rowLabel", { row: entry.row })} · <strong>{entry.outputCode}</strong> · {entry.outputName}
                    </li>)}</ul>
                </div>}

                {preview.created.length > 0 && <section className="space-y-2">
                    <h4 className="text-sm font-semibold text-ink-900">{t("rawMaterialTransformation.bulk.createdTitle", { count: preview.created.length })}</h4>
                    <ItemsTable items={preview.created} />
                </section>}

                {preview.updated.length > 0 && <section className="space-y-2">
                    <h4 className="text-sm font-semibold text-ink-900">{t("rawMaterialTransformation.bulk.updatedTitle", { count: preview.updated.length })}</h4>
                    <ItemsTable items={preview.updated} />
                </section>}

                <div className="flex flex-col gap-3 rounded-control border border-line bg-canvas p-4 sm:flex-row sm:items-center sm:justify-between">
                    <p className="text-sm text-ink-600">{t(preview.issues.length ? "rawMaterialTransformation.bulk.fixFirst" : changes ? "rawMaterialTransformation.bulk.confirmHelp" : "rawMaterialTransformation.bulk.nothingChanged")}</p>
                    <Button disabled={!canConfirm} onClick={() => { if (file && preview?.previewHash && canConfirm) confirm.mutate({ file, hash: preview.previewHash }) }}><Save size={16} aria-hidden />{t(confirm.isPending ? "rawMaterialTransformation.bulk.saving" : "rawMaterialTransformation.bulk.confirm", { count: changes })}</Button>
                </div>
            </div>}
        </div>
    </CollapsibleImportCard>
}
