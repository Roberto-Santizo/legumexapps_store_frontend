import { Fragment, useRef, useState } from "react"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useTranslation } from "react-i18next"
import { AlertTriangle, Download, FileCheck, Save } from "lucide-react"
import { toast } from "sonner"
import {
    confirmUnprocessedRawMaterialsBulkAPI,
    downloadUnprocessedRawMaterialsWorkbookAPI,
    previewUnprocessedRawMaterialsBulkAPI,
} from "@/feature/rawMaterialTransformation/api/unprocessedRawMaterial.api"
import type { SourceBulkPreview } from "@/feature/rawMaterialTransformation/schema/sourceBulkUpdate.schema"
import { formatSourceCost } from "@/feature/rawMaterialTransformation/util/formatSourceCost"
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

const FILENAME = "materias-primas-origen.xlsx"
// Pantallas que muestran orígenes, transformaciones o el costo de las materias primas procesadas.
const INVALIDATED = ["unprocessedRawMaterials", "rawMaterialTransformations", "rawMaterials", "rawMaterial", "transformationOutputs", "lineCapacities"]

type FieldChange = SourceBulkPreview["updated"][number]["fields"][number]

function FieldValue({ change, value }: Readonly<{ change: FieldChange; value: string | null }>) {
    const { t, i18n } = useTranslation()
    if (value == null) return <span className="text-ink-500">{t("unprocessedRawMaterial.yieldNotSet")}</span>
    if (change.field === "ingredientType") return <>{t(`rawMaterial.form.ingredientTypeOptions.${value}`)}</>
    if (change.field === "costPerPound") return <>{formatSourceCost(Number(value), i18n.language)}</>
    if (change.field === "yieldPercentage") return <>{Number(value).toLocaleString(numberLocale(i18n.language), { maximumFractionDigits: 4 })} %</>
    return <>{value}</>
}

function Percent({ change }: Readonly<{ change: FieldChange }>) {
    const { t } = useTranslation()
    const tone = change.warning ? "border-warning-border bg-warning-bg text-warning-fg" : "border-line bg-canvas text-ink-700"
    const label = change.percent != null ? `${change.percent > 0 ? "+" : ""}${change.percent}%` : null
    return <span className="flex flex-wrap items-center justify-end gap-1">
        {label && <span className={`whitespace-nowrap rounded-full border px-2 py-0.5 text-xs font-semibold tabular-nums ${tone}`}>{label}</span>}
        {change.warning && <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-warning-border bg-warning-bg px-2 py-0.5 text-xs font-semibold text-warning-fg">
            <AlertTriangle size={12} aria-hidden />{t(`unprocessedRawMaterial.bulk.warnings.${change.warning}`)}
        </span>}
    </span>
}

// Carga masiva de Materias primas de origen: descargar el Excel con los orígenes de hoy, agregar filas (crear) o cambiar
// datos (actualizar), revisar la vista previa con el costo recalculado de cada transformación y guardar todo o nada.
// Con heading se muestra como un paso de la Carga de Producción.
export function SourceBulkUpdatePanel({ heading }: Readonly<{ heading?: ImportStepHeading }>) {
    const { t, i18n } = useTranslation()
    const queryClient = useQueryClient()
    const input = useRef<HTMLInputElement>(null)
    const [file, setFile] = useState<File | null>(null)
    const [preview, setPreview] = useState<SourceBulkPreview | null>(null)
    const [fileError, setFileError] = useState(false)
    const download = useMutation({ mutationFn: downloadUnprocessedRawMaterialsWorkbookAPI, onSuccess: blob => blob && downloadBlob(blob, FILENAME), onError: showErrorToast })
    const validate = useMutation({ mutationFn: previewUnprocessedRawMaterialsBulkAPI, onSuccess: setPreview })
    const confirm = useMutation({
        mutationFn: ({ file, hash }: { file: File; hash: string }) => confirmUnprocessedRawMaterialsBulkAPI(file, hash),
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
    const cost = (value: number | null) => value == null ? "—" : formatSourceCost(value, i18n.language)

    function selectFile(next: File | null) {
        setPreview(null); validate.reset(); confirm.reset()
        const invalid = !!next && !isValidImportFile(next)
        setFileError(invalid)
        setFile(invalid ? null : next)
    }

    const stats = preview ? [
        { key: "created", value: preview.summary.created, tone: "border-brand-200 bg-brand-50 text-brand-800" },
        { key: "updated", value: preview.summary.updated, tone: "border-brand-200 bg-brand-50 text-brand-800" },
        { key: "recalculated", value: preview.summary.recalculated, tone: "border-line bg-canvas text-ink-900" },
        { key: "unchanged", value: preview.summary.unchanged, tone: "border-line bg-canvas text-ink-900" },
        { key: "warnings", value: preview.summary.warnings, tone: preview.summary.warnings ? "border-warning-border bg-warning-bg text-warning-fg" : "border-line bg-canvas text-ink-900" },
        { key: "errors", value: preview.issues.length, tone: preview.issues.length ? "border-danger-border bg-danger-bg text-danger" : "border-line bg-canvas text-ink-900" },
    ] : []

    const card = heading ?? { title: t("unprocessedRawMaterial.bulk.title"), subtitle: t("unprocessedRawMaterial.bulk.subtitle"), storageKey: "legumex.sourceBulkUpdate" }

    return <CollapsibleImportCard {...card}>
        <div className="space-y-4">
            <ImportInstructions>{t("unprocessedRawMaterial.bulk.description")}</ImportInstructions>
            <div className="flex flex-col gap-3 md:flex-row md:items-end">
                <Button variant="secondary" disabled={busy} onClick={() => download.mutate()} className="shrink-0"><Download size={16} aria-hidden />{t(download.isPending ? "unprocessedRawMaterial.bulk.downloading" : "unprocessedRawMaterial.bulk.download")}</Button>
                <div className="min-w-0 flex-1"><ImportFilePicker inputRef={input} file={file} accept=".xlsx" disabled={busy} onFileSelect={selectFile} /></div>
                <Button variant="secondary" disabled={!file || busy} onClick={() => { if (file) { setPreview(null); confirm.reset(); validate.mutate(file) } }}><FileCheck size={16} aria-hidden />{t(validate.isPending ? "unprocessedRawMaterial.bulk.validating" : "unprocessedRawMaterial.bulk.validate")}</Button>
            </div>

            {(fileError || error) && <div role="alert" className="rounded-control border border-danger-border bg-danger-bg p-4 text-sm text-danger">
                <p className="font-semibold">{fileError ? t("unprocessedRawMaterial.bulk.fileError") : error?.message || t("errors.server_status", { status: "?" })}</p>
                {errorRows.length > 0 && <ul className="mt-2 max-h-64 space-y-2 overflow-y-auto">{errorRows.map((issue, index) => <li key={index}>{t("common.rowLabel", { row: issue.row })} · {issue.field}: {issue.message}</li>)}</ul>}
            </div>}

            {preview && <div className="space-y-4 border-t border-line pt-4">
                <h3 className="font-semibold text-ink-900">{t("unprocessedRawMaterial.bulk.previewTitle")}</h3>
                <output className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">{stats.map(stat => <div key={stat.key} className={`rounded-control border p-3 ${stat.tone}`}>
                    <p className="text-xl font-semibold tabular-nums">{stat.value}</p><p className="text-xs">{t(`unprocessedRawMaterial.bulk.stats.${stat.key}`)}</p>
                </div>)}</output>

                {preview.issues.length > 0 && <div role="alert" className="rounded-control border border-danger-border bg-danger-bg p-4">
                    <p className="mb-2 text-sm font-semibold text-danger">{t("unprocessedRawMaterial.bulk.issuesTitle", { count: preview.issues.length })}</p>
                    <ul className="max-h-72 space-y-2 overflow-y-auto text-sm text-danger">{preview.issues.map((issue, index) => <li key={index}><strong>{t("common.rowLabel", { row: issue.row })} · {issue.field}</strong>: {issue.message}</li>)}</ul>
                </div>}

                {preview.created.length > 0 && <section className="space-y-2">
                    <h4 className="text-sm font-semibold text-ink-900">{t("unprocessedRawMaterial.bulk.createdTitle", { count: preview.created.length })}</h4>
                    <TableContainer className="max-h-80 overflow-auto"><Table>
                        <TableHead className="sticky top-0"><TableRow>
                            <Th>{t("unprocessedRawMaterial.code")}</Th><Th>{t("unprocessedRawMaterial.name")}</Th><Th>{t("unprocessedRawMaterial.bulk.fields.ingredientType")}</Th>
                            <Th className="text-right">{t("unprocessedRawMaterial.cost")}</Th><Th className="text-right">{t("unprocessedRawMaterial.yield")}</Th>
                        </TableRow></TableHead>
                        <TableBody>{preview.created.map(source => <TableRow key={source.row}>
                            <Td className="font-semibold">{source.code}</Td>
                            <Td className="whitespace-normal">{source.displayName}</Td>
                            <Td>{t(`rawMaterial.form.ingredientTypeOptions.${source.ingredientType}`)}</Td>
                            <Td className="text-right tabular-nums">{cost(source.costPerPound)}</Td>
                            <Td className="text-right tabular-nums">{source.yieldPercentage.toLocaleString(numberLocale(i18n.language), { maximumFractionDigits: 4 })} %</Td>
                        </TableRow>)}</TableBody>
                    </Table></TableContainer>
                </section>}

                {preview.updated.length > 0 && <section className="space-y-2">
                    <h4 className="text-sm font-semibold text-ink-900">{t("unprocessedRawMaterial.bulk.updatedTitle", { count: preview.updated.length })}</h4>
                    <TableContainer className="max-h-[32rem] overflow-auto"><Table>
                        <TableHead className="sticky top-0"><TableRow>{["source", "field", "before", "after", "change"].map(key => <Th key={key}>{t(`unprocessedRawMaterial.bulk.columns.${key}`)}</Th>)}</TableRow></TableHead>
                        <TableBody>{preview.updated.map(source => <Fragment key={source.row}>
                            {source.fields.map((field, index) => <TableRow key={field.field}>
                                {index === 0 && <Td rowSpan={source.fields.length + (source.transformations.length ? 1 : 0)} className="align-top"><span className="block font-semibold">{source.code}</span><span className="block max-w-72 whitespace-normal text-xs">{source.displayName}</span></Td>}
                                <Td>{t(`unprocessedRawMaterial.bulk.fields.${field.field}`)}</Td>
                                <Td className="text-right tabular-nums text-ink-600"><FieldValue change={field} value={field.before} /></Td>
                                <Td className="text-right font-semibold tabular-nums"><FieldValue change={field} value={field.after} /></Td>
                                <Td><Percent change={field} /></Td>
                            </TableRow>)}
                            {source.transformations.length > 0 && <TableRow>
                                <Td colSpan={4} className="bg-canvas">
                                    <p className="mb-1 text-xs font-semibold text-ink-700">{t("unprocessedRawMaterial.bulk.transformationsTitle", { count: source.transformations.length })}</p>
                                    <ul className="space-y-0.5 text-xs text-ink-700">{source.transformations.map(entry => <li key={entry.code} className="tabular-nums">
                                        <strong>{entry.code}</strong>: {cost(entry.before)} → <strong>{cost(entry.after)}</strong> {t("unprocessedRawMaterial.bulk.perPound")}
                                    </li>)}</ul>
                                </Td>
                            </TableRow>}
                        </Fragment>)}</TableBody>
                    </Table></TableContainer>
                </section>}

                <div className="flex flex-col gap-3 rounded-control border border-line bg-canvas p-4 sm:flex-row sm:items-center sm:justify-between">
                    <p className="text-sm text-ink-600">{t(preview.issues.length ? "unprocessedRawMaterial.bulk.fixFirst" : changes ? "unprocessedRawMaterial.bulk.confirmHelp" : "unprocessedRawMaterial.bulk.nothingChanged")}</p>
                    <Button disabled={!canConfirm} onClick={() => { if (file && preview?.previewHash && canConfirm) confirm.mutate({ file, hash: preview.previewHash }) }}><Save size={16} aria-hidden />{t(confirm.isPending ? "unprocessedRawMaterial.bulk.saving" : "unprocessedRawMaterial.bulk.confirm", { count: changes })}</Button>
                </div>
            </div>}
        </div>
    </CollapsibleImportCard>
}
