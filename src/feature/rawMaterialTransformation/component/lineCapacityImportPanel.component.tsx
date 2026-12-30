import { useRef, useState } from "react"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useTranslation } from "react-i18next"
import { AlertTriangle, Download, FileCheck, Save } from "lucide-react"
import { toast } from "sonner"
import { confirmLineCapacitiesBulkAPI, downloadLineCapacitiesWorkbookAPI, previewLineCapacitiesBulkAPI } from "@/feature/rawMaterialTransformation/api/lineCapacity.api"
import type { LineCapacityImportPreview } from "@/feature/rawMaterialTransformation/schema/lineCapacityImport.schema"
import { BulkImportApiError } from "@/shared/api/bulkImport.api"
import { Button } from "@/shared/component/button.component"
import { CollapsibleImportCard, type ImportStepHeading } from "@/shared/component/bulkImportPanel.component"
import { ImportFilePicker } from "@/shared/component/importFilePicker.component"
import { ImportInstructions } from "@/shared/component/importInstructions.component"
import { Table, TableBody, TableContainer, TableHead, TableRow, Td, Th } from "@/shared/component/table.component"
import { numberLocale } from "@/shared/format/number"
import { downloadBlob } from "@/shared/utils/downloadBlob"
import { isValidImportFile } from "@/shared/utils/importFile"
import { showErrorToast } from "@/shared/i18n/showErrorToast"

const FILENAME = "rendimientos-por-linea.xlsx"
// Pantallas que muestran rendimientos, rutas, transformaciones o el costo de las materias primas procesadas.
const INVALIDATED = ["lineCapacities", "operationOptions", "routeOutputPreview", "rawMaterialTransformations", "rawMaterials", "rawMaterial", "productSetup"]

// Carga del archivo de rendimientos que entrega planta (LINEA | CODIGO LINEA | CODIGO SKU | PRODUCTO | RENDIMIENTO), tal
// cual: vista previa con lo nuevo, lo que cambia y las líneas que no existen en el sistema; luego guardar todo o nada.
// Con heading se muestra como un paso de la Carga de Producción.
export function LineCapacityImportPanel({ heading }: Readonly<{ heading?: ImportStepHeading }>) {
    const { t, i18n } = useTranslation()
    const queryClient = useQueryClient()
    const input = useRef<HTMLInputElement>(null)
    const [file, setFile] = useState<File | null>(null)
    const [preview, setPreview] = useState<LineCapacityImportPreview | null>(null)
    const [fileError, setFileError] = useState(false)
    const download = useMutation({ mutationFn: downloadLineCapacitiesWorkbookAPI, onSuccess: blob => blob && downloadBlob(blob, FILENAME), onError: showErrorToast })
    const validate = useMutation({ mutationFn: previewLineCapacitiesBulkAPI, onSuccess: setPreview })
    const confirm = useMutation({
        mutationFn: ({ file, hash }: { file: File; hash: string }) => confirmLineCapacitiesBulkAPI(file, hash),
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
    const amount = (value: number) => value.toLocaleString(numberLocale(i18n.language), { maximumFractionDigits: 4 })

    function selectFile(next: File | null) {
        setPreview(null); validate.reset(); confirm.reset()
        const invalid = !!next && !isValidImportFile(next)
        setFileError(invalid)
        setFile(invalid ? null : next)
    }

    const neutral = "border-line bg-canvas text-ink-900"
    const stats = preview ? [
        { key: "created", value: preview.summary.created, tone: "border-brand-200 bg-brand-50 text-brand-800" },
        { key: "updated", value: preview.summary.updated, tone: "border-brand-200 bg-brand-50 text-brand-800" },
        { key: "unchanged", value: preview.summary.unchanged, tone: neutral },
        { key: "skippedZero", value: preview.summary.skippedZero, tone: neutral },
        { key: "skippedUnknownLine", value: preview.summary.skippedUnknownLine, tone: preview.summary.skippedUnknownLine ? "border-warning-border bg-warning-bg text-warning-fg" : neutral },
        { key: "recalculated", value: preview.summary.recalculated, tone: neutral },
        { key: "warnings", value: preview.summary.warnings, tone: preview.summary.warnings ? "border-warning-border bg-warning-bg text-warning-fg" : neutral },
        { key: "errors", value: preview.issues.length, tone: preview.issues.length ? "border-danger-border bg-danger-bg text-danger" : neutral },
    ] : []
    const line = (row: { lineCode: string; templateCode: string }) => row.lineCode === row.templateCode ? row.lineCode : `${row.lineCode} · ${row.templateCode}`

    const card = heading ?? { title: t("lineCapacity.bulk.title"), subtitle: t("lineCapacity.bulk.subtitle"), storageKey: "legumex.lineCapacityImport" }

    return <CollapsibleImportCard {...card}>
        <div className="space-y-4">
            <ImportInstructions>{t("lineCapacity.bulk.description")}</ImportInstructions>
            <div className="flex flex-col gap-3 md:flex-row md:items-end">
                <Button variant="secondary" disabled={busy} onClick={() => download.mutate()} className="shrink-0"><Download size={16} aria-hidden />{t(download.isPending ? "lineCapacity.bulk.downloading" : "lineCapacity.bulk.download")}</Button>
                <div className="min-w-0 flex-1"><ImportFilePicker inputRef={input} file={file} accept=".xlsx" disabled={busy} onFileSelect={selectFile} /></div>
                <Button variant="secondary" disabled={!file || busy} onClick={() => { if (file) { setPreview(null); confirm.reset(); validate.mutate(file) } }}><FileCheck size={16} aria-hidden />{t(validate.isPending ? "lineCapacity.bulk.validating" : "lineCapacity.bulk.validate")}</Button>
            </div>

            {(fileError || error) && <div role="alert" className="rounded-control border border-danger-border bg-danger-bg p-4 text-sm text-danger">
                <p className="font-semibold">{fileError ? t("lineCapacity.bulk.fileError") : error?.message || t("errors.server_status", { status: "?" })}</p>
                {errorRows.length > 0 && <ul className="mt-2 max-h-64 space-y-2 overflow-y-auto">{errorRows.map((issue, index) => <li key={index}>{t("common.rowLabel", { row: issue.row })} · {issue.field}: {issue.message}</li>)}</ul>}
            </div>}

            {preview && <div className="space-y-4 border-t border-line pt-4">
                <h3 className="font-semibold text-ink-900">{t("lineCapacity.bulk.previewTitle", { rows: preview.summary.rows })}</h3>
                <output className="grid grid-cols-2 gap-3 md:grid-cols-4">{stats.map(stat => <div key={stat.key} className={`rounded-control border p-3 ${stat.tone}`}>
                    <p className="text-xl font-semibold tabular-nums">{stat.value}</p><p className="text-xs">{t(`lineCapacity.bulk.stats.${stat.key}`)}</p>
                </div>)}</output>

                {preview.issues.length > 0 && <div role="alert" className="rounded-control border border-danger-border bg-danger-bg p-4">
                    <p className="mb-2 text-sm font-semibold text-danger">{t("lineCapacity.bulk.issuesTitle", { count: preview.issues.length })}</p>
                    <ul className="max-h-72 space-y-2 overflow-y-auto text-sm text-danger">{preview.issues.map((issue, index) => <li key={index}><strong>{t("common.rowLabel", { row: issue.row })} · {issue.field}</strong>: {issue.message}</li>)}</ul>
                </div>}

                {preview.unknownLines.length > 0 && <div role="status" className="rounded-control border border-warning-border bg-warning-bg p-4 text-sm text-ink-900">
                    <p className="mb-1 flex items-center gap-2 font-semibold"><AlertTriangle size={16} aria-hidden />{t("lineCapacity.bulk.unknownTitle", { count: preview.unknownLines.length })}</p>
                    <p className="mb-2 text-xs text-ink-700">{t("lineCapacity.bulk.unknownHelp")}</p>
                    <ul className="max-h-48 columns-1 gap-6 overflow-y-auto text-xs sm:columns-2">{preview.unknownLines.map(entry => <li key={entry.lineCode} className="break-inside-avoid py-0.5">
                        <strong>{entry.lineCode}</strong>{entry.lineName && ` · ${entry.lineName}`} · {t("lineCapacity.bulk.rows", { count: entry.rows })}
                    </li>)}</ul>
                </div>}

                {preview.created.length > 0 && <section className="space-y-2">
                    <h4 className="text-sm font-semibold text-ink-900">{t("lineCapacity.bulk.createdTitle", { count: preview.created.length })}</h4>
                    <TableContainer className="max-h-80 overflow-auto"><Table>
                        <TableHead className="sticky top-0"><TableRow>
                            <Th>{t("lineCapacity.template")}</Th><Th>{t("lineCapacity.sku")}</Th><Th className="text-right">{t("lineCapacity.capacity")}</Th><Th>{t("lineCapacity.primary")}</Th>
                        </TableRow></TableHead>
                        <TableBody>{preview.created.map(row => <TableRow key={row.row}>
                            <Td className="font-semibold">{line(row)}</Td>
                            <Td className="whitespace-normal"><span className="block font-semibold">{row.skuCode}</span><span className="block text-xs text-ink-600">{row.productName}</span></Td>
                            <Td className="text-right tabular-nums">{amount(row.capacityLbPerHour)}</Td>
                            <Td>{row.isPrimary ? t("lineCapacity.primaryYes") : "—"}</Td>
                        </TableRow>)}</TableBody>
                    </Table></TableContainer>
                </section>}

                {preview.updated.length > 0 && <section className="space-y-2">
                    <h4 className="text-sm font-semibold text-ink-900">{t("lineCapacity.bulk.updatedTitle", { count: preview.updated.length })}</h4>
                    <TableContainer className="max-h-[32rem] overflow-auto"><Table>
                        <TableHead className="sticky top-0"><TableRow>
                            <Th>{t("lineCapacity.template")}</Th><Th>{t("lineCapacity.sku")}</Th><Th className="text-right">{t("lineCapacity.bulk.before")}</Th>
                            <Th className="text-right">{t("lineCapacity.bulk.after")}</Th><Th>{t("lineCapacity.bulk.change")}</Th>
                        </TableRow></TableHead>
                        <TableBody>{preview.updated.map(row => <TableRow key={row.row}>
                            <Td className="font-semibold">{line(row)}</Td>
                            <Td className="whitespace-normal"><span className="block font-semibold">{row.skuCode}</span><span className="block text-xs text-ink-600">{row.productName}</span></Td>
                            <Td className="text-right tabular-nums text-ink-600">{amount(row.before)}</Td>
                            <Td className="text-right font-semibold tabular-nums">{amount(row.after)}</Td>
                            <Td><span className="flex flex-wrap items-center gap-1 text-xs">
                                {row.percent !== null && row.before !== row.after && <span className={`whitespace-nowrap rounded-full border px-2 py-0.5 font-semibold tabular-nums ${row.warning ? "border-warning-border bg-warning-bg text-warning-fg" : "border-line bg-canvas text-ink-700"}`}>{row.percent > 0 ? "+" : ""}{row.percent}%</span>}
                                {row.primaryBefore !== row.primaryAfter && <span className="rounded-full border border-line bg-canvas px-2 py-0.5">{t(row.primaryAfter ? "lineCapacity.bulk.nowPrimary" : "lineCapacity.bulk.noLongerPrimary")}</span>}
                                {row.reactivated && <span className="rounded-full border border-line bg-canvas px-2 py-0.5">{t("lineCapacity.bulk.reactivated")}</span>}
                                {row.recalculated > 0 && <span className="text-ink-600">{t("lineCapacity.bulk.recalculates", { count: row.recalculated })}</span>}
                            </span></Td>
                        </TableRow>)}</TableBody>
                    </Table></TableContainer>
                </section>}

                <div className="flex flex-col gap-3 rounded-control border border-line bg-canvas p-4 sm:flex-row sm:items-center sm:justify-between">
                    <p className="text-sm text-ink-600">{t(preview.issues.length ? "lineCapacity.bulk.fixFirst" : changes ? "lineCapacity.bulk.confirmHelp" : "lineCapacity.bulk.nothingChanged")}</p>
                    <Button disabled={!canConfirm} onClick={() => { if (file && preview?.previewHash && canConfirm) confirm.mutate({ file, hash: preview.previewHash }) }}><Save size={16} aria-hidden />{t(confirm.isPending ? "lineCapacity.bulk.saving" : "lineCapacity.bulk.confirm", { count: changes })}</Button>
                </div>
            </div>}
        </div>
    </CollapsibleImportCard>
}
