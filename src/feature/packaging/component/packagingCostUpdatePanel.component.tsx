import { Fragment, useRef, useState } from "react"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useTranslation } from "react-i18next"
import { AlertTriangle, Download, FileCheck, Save } from "lucide-react"
import { toast } from "sonner"
import { confirmPackagingCostUpdateAPI, downloadPackagingCostsAPI, previewPackagingCostUpdateAPI } from "@/feature/packaging/api/packaging.api"
import type { PackagingCostUpdatePreview } from "@/feature/packaging/schema/packagingCostUpdate.schema"
import { BulkImportApiError } from "@/shared/api/bulkImport.api"
import { Button } from "@/shared/component/button.component"
import { CollapsibleImportCard } from "@/shared/component/bulkImportPanel.component"
import { ImportFilePicker } from "@/shared/component/importFilePicker.component"
import { ImportInstructions } from "@/shared/component/importInstructions.component"
import { Table, TableBody, TableContainer, TableHead, TableRow, Td, Th } from "@/shared/component/table.component"
import { downloadBlob } from "@/shared/utils/downloadBlob"
import { isValidImportFile } from "@/shared/utils/importFile"
import { showErrorToast } from "@/shared/i18n/showErrorToast"

const FILENAME = "actualizar-costos-empaques.xlsx"
// Pantallas que muestran costos de empaque y deben leerlos de nuevo.
const INVALIDATED = ["packagings", "packaging", "palletKit", "productVariantUnitMaterials", "productVariantIntermediateMaterials", "productVariantPalletMaterials"]

type FieldChange = PackagingCostUpdatePreview["changes"][number]["fields"][number]

function Amount({ value, language }: Readonly<{ value: string | null; language: string }>) {
    const { t } = useTranslation()
    if (value == null) return <span className="text-ink-500">{t("packaging.costUpdate.empty")}</span>
    return <>{Number(value).toLocaleString(language, { maximumFractionDigits: 12 })}</>
}

function Change({ change }: Readonly<{ change: FieldChange }>) {
    const { t } = useTranslation()
    const tone = change.warning ? "border-warning-border bg-warning-bg text-warning-fg" : "border-line bg-canvas text-ink-700"
    const label = change.percent != null ? `${change.percent > 0 ? "+" : ""}${change.percent}%` : null
    return <span className="flex flex-wrap items-center justify-end gap-1">
        {label && <span className={`whitespace-nowrap rounded-full border px-2 py-0.5 text-xs font-semibold tabular-nums ${tone}`}>{label}</span>}
        {change.warning && <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-warning-border bg-warning-bg px-2 py-0.5 text-xs font-semibold text-warning-fg">
            <AlertTriangle size={12} aria-hidden />{t(`packaging.costUpdate.warnings.${change.warning}`)}
        </span>}
    </span>
}

export function PackagingCostUpdatePanel() {
    const { t, i18n } = useTranslation()
    const queryClient = useQueryClient()
    const input = useRef<HTMLInputElement>(null)
    const [file, setFile] = useState<File | null>(null)
    const [preview, setPreview] = useState<PackagingCostUpdatePreview | null>(null)
    const [fileError, setFileError] = useState(false)
    const download = useMutation({ mutationFn: downloadPackagingCostsAPI, onSuccess: blob => blob && downloadBlob(blob, FILENAME), onError: showErrorToast })
    const validate = useMutation({ mutationFn: previewPackagingCostUpdateAPI, onSuccess: setPreview })
    const confirm = useMutation({
        mutationFn: ({ file, hash }: { file: File; hash: string }) => confirmPackagingCostUpdateAPI(file, hash),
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
    const canConfirm = !!file && !busy && !!preview?.previewHash && preview.issues.length === 0 && preview.changes.length > 0

    function selectFile(next: File | null) {
        setPreview(null); validate.reset(); confirm.reset()
        const invalid = !!next && !isValidImportFile(next)
        setFileError(invalid)
        setFile(invalid ? null : next)
    }

    const stats = preview ? [
        { key: "changed", value: preview.summary.changed, tone: "border-brand-200 bg-brand-50 text-brand-800" },
        { key: "unchanged", value: preview.summary.unchanged, tone: "border-line bg-canvas text-ink-900" },
        { key: "warnings", value: preview.summary.warnings, tone: preview.summary.warnings ? "border-warning-border bg-warning-bg text-warning-fg" : "border-line bg-canvas text-ink-900" },
        { key: "errors", value: preview.issues.length, tone: preview.issues.length ? "border-danger-border bg-danger-bg text-danger" : "border-line bg-canvas text-ink-900" },
    ] : []

    return <CollapsibleImportCard title={t("packaging.costUpdate.title")} subtitle={t("packaging.costUpdate.subtitle")} storageKey="legumex.packagingCostUpdate">
        <div className="space-y-4">
            <ImportInstructions>{t("packaging.costUpdate.description")}</ImportInstructions>
            <div className="flex flex-col gap-3 md:flex-row md:items-end">
                <Button variant="secondary" disabled={busy} onClick={() => download.mutate()} className="shrink-0"><Download size={16} aria-hidden />{t(download.isPending ? "packaging.costUpdate.downloading" : "packaging.costUpdate.download")}</Button>
                <div className="min-w-0 flex-1"><ImportFilePicker inputRef={input} file={file} accept=".xlsx" disabled={busy} onFileSelect={selectFile} /></div>
                <Button variant="secondary" disabled={!file || busy} onClick={() => { if (file) { setPreview(null); confirm.reset(); validate.mutate(file) } }}><FileCheck size={16} aria-hidden />{t(validate.isPending ? "packaging.costUpdate.validating" : "packaging.costUpdate.validate")}</Button>
            </div>

            {(fileError || error) && <div role="alert" className="rounded-control border border-danger-border bg-danger-bg p-4 text-sm text-danger">
                <p className="font-semibold">{fileError ? t("packaging.costUpdate.fileError") : error?.message || t("errors.server_status", { status: "?" })}</p>
                {errorRows.length > 0 && <ul className="mt-2 max-h-64 space-y-2 overflow-y-auto">{errorRows.map((issue, index) => <li key={index}>{t("common.rowLabel", { row: issue.row })} · {issue.field}: {issue.message}</li>)}</ul>}
            </div>}

            {preview && <div className="space-y-4 border-t border-line pt-4">
                <h3 className="font-semibold text-ink-900">{t("packaging.costUpdate.previewTitle")}</h3>
                <output className="grid grid-cols-2 gap-3 lg:grid-cols-4">{stats.map(stat => <div key={stat.key} className={`rounded-control border p-3 ${stat.tone}`}>
                    <p className="text-xl font-semibold tabular-nums">{stat.value}</p><p className="text-xs">{t(`packaging.costUpdate.stats.${stat.key}`)}</p>
                </div>)}</output>

                {preview.issues.length > 0 && <div role="alert" className="rounded-control border border-danger-border bg-danger-bg p-4">
                    <p className="mb-2 text-sm font-semibold text-danger">{t("packaging.costUpdate.issuesTitle", { count: preview.issues.length })}</p>
                    <ul className="max-h-72 space-y-2 overflow-y-auto text-sm text-danger">{preview.issues.map((issue, index) => <li key={index}><strong>{t("common.rowLabel", { row: issue.row })} · {issue.field}</strong>: {issue.message}</li>)}</ul>
                </div>}

                {preview.changes.length > 0 && <TableContainer className="max-h-[32rem] overflow-auto"><Table>
                    <TableHead className="sticky top-0"><TableRow>{["material", "field", "before", "after", "change"].map(key => <Th key={key}>{t(`packaging.costUpdate.columns.${key}`)}</Th>)}</TableRow></TableHead>
                    <TableBody>{preview.changes.map(change => <Fragment key={change.id}>{change.fields.map((field, index) => <TableRow key={field.field}>
                        {index === 0 && <Td rowSpan={change.fields.length} className="align-top"><span className="block font-semibold">{change.code}</span><span className="block max-w-72 whitespace-normal text-xs">{change.displayName}</span></Td>}
                        <Td>{t(`packaging.costUpdate.fields.${field.field}`)}</Td>
                        <Td className="text-right tabular-nums text-ink-600"><Amount value={field.before} language={i18n.language} /></Td>
                        <Td className="text-right font-semibold tabular-nums"><Amount value={field.after} language={i18n.language} /></Td>
                        <Td><Change change={field} /></Td>
                    </TableRow>)}</Fragment>)}</TableBody>
                </Table></TableContainer>}

                <div className="flex flex-col gap-3 rounded-control border border-line bg-canvas p-4 sm:flex-row sm:items-center sm:justify-between">
                    <p className="text-sm text-ink-600">{t(preview.issues.length ? "packaging.costUpdate.fixFirst" : preview.changes.length ? "packaging.costUpdate.confirmHelp" : "packaging.costUpdate.nothingChanged")}</p>
                    <Button disabled={!canConfirm} onClick={() => { if (file && preview?.previewHash && canConfirm) confirm.mutate({ file, hash: preview.previewHash }) }}><Save size={16} aria-hidden />{t(confirm.isPending ? "packaging.costUpdate.saving" : "packaging.costUpdate.confirm", { count: preview.changes.length })}</Button>
                </div>
            </div>}
        </div>
    </CollapsibleImportCard>
}
