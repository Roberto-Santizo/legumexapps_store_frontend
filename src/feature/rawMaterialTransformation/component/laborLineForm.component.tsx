import { MissingFieldsNotice } from "@/shared/component/missingFieldsNotice.component"
import { readRemembered } from "@/shared/utils/rememberedValues"
import { useEffect, useState } from "react"
import { useFieldArray, useForm, useWatch } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { useTranslation } from "react-i18next"
import { laborLineSchema } from "@/feature/rawMaterialTransformation/schema/laborTemplate.schema"
import type { LaborLine } from "@/feature/rawMaterialTransformation/schema/laborTemplate.schema"
import { consecutivePositionCodes, positionCodeConflicts } from "@/feature/rawMaterialTransformation/util/laborLinePositions"
import { Button } from "@/shared/component/button.component"
import { FormField } from "@/shared/component/formField.component"
import { Input } from "@/shared/component/input.component"
import { Select } from "@/shared/component/select.component"
import { Checkbox } from "@/shared/component/checkbox.component"

import { LaborClipboardPaste } from "./laborClipboardPaste.component"
import { pasteLinePositions } from "../util/laborClipboard"

const MAX_POSITIONS = 500

type Props = { line: LaborLine; otherLines?: LaborLine[]; isSaving: boolean; onSave: (line: LaborLine) => void; onDirtyChange?: (dirty: boolean) => void }

export function LaborLineForm({ line, otherLines = [], isSaving, onSave, onDirtyChange }: Readonly<Props>) {
    const { t } = useTranslation()
    const form = useForm<LaborLine>({ resolver: zodResolver(laborLineSchema), defaultValues: line.code === "" ? { ...line,
        plantName: readRemembered("laborLine.plantName") ?? line.plantName,
        shift: readRemembered("laborLine.shift") === "PM" ? "PM" : readRemembered("laborLine.shift") === "AM" ? "AM" : line.shift,
    } : line })
    const { fields, append, remove } = useFieldArray({ control: form.control, name: "positions" })
    const positions = useWatch({ control: form.control, name: "positions" }) ?? []
    const { errors, isDirty } = form.formState
    useEffect(() => { onDirtyChange?.(isDirty) }, [isDirty, onDirtyChange])
    // Agregar varias posiciones: código inicial con número al final (1LNDTA006) + cantidad + puesto.
    const [bulk, setBulk] = useState({ firstCode: "", count: "", jobTitle: "" })
    const bulkCodes = consecutivePositionCodes(bulk.firstCode, Number(bulk.count))
    const canBulk = bulkCodes.length > 0 && bulk.jobTitle.trim() !== "" && fields.length + bulkCodes.length <= MAX_POSITIONS
    const addBulk = () => {
        append(bulkCodes.map(code => ({ code, jobTitle: bulk.jobTitle.trim().toLocaleUpperCase() })))
        setBulk({ firstCode: "", count: "", jobTitle: bulk.jobTitle })
    }
    const others = otherLines.filter(other => other.code !== line.code)
    const conflicts = positionCodeConflicts(positions, others)
    // Antes de agregar: avisa si los códigos consecutivos ya existen en esta línea o en otra.
    const bulkConflicts = positionCodeConflicts(bulkCodes.map(code => ({ code })), [...others, { ...line, code: line.code || "—", positions }])
    const showMissingFields = form.formState.isSubmitted && (Object.keys(errors).length > 0 || conflicts.repeated.length > 0)
    return <form onSubmit={form.handleSubmit(value => { if (!conflicts.repeated.length) onSave(value) })} noValidate className="space-y-4">
        <p className="text-sm text-ink-600">{t("laborTemplate.lineEditHelp")}</p>
        <div className="grid gap-x-4 sm:grid-cols-2">
            <FormField label={t("laborTemplate.lineCode")} htmlFor="line-code" required><Input id="line-code" readOnly={line.code !== ""} {...form.register("code")} /></FormField>
            <FormField label={t("laborTemplate.plant")} htmlFor="line-plant" required><Input id="line-plant" {...form.register("plantName")} /></FormField>
            <FormField label={t("laborTemplate.lineName")} htmlFor="line-name" required><Input id="line-name" {...form.register("displayName")} /></FormField>
            <FormField label={t("laborTemplate.shift")} htmlFor="line-shift" required><Select id="line-shift" {...form.register("shift")}><option value="AM">AM</option><option value="PM">PM</option></Select></FormField>
        </div><Checkbox label={t("laborTemplate.active")} {...form.register("isActive")} />
        <div className="overflow-x-auto"><table className="w-full min-w-[520px] text-sm"><thead><tr><th className="p-2 text-left">{t("laborTemplate.positionCode")}</th><th className="p-2 text-left">{t("laborTemplate.jobTitle")}</th><th className="p-2">{t("laborTemplate.actions")}</th></tr></thead><tbody>{fields.map((field, index) => <tr key={field.id}><td className="p-2"><Input aria-label={`${t("laborTemplate.positionCode")} ${index + 1}`} hasError={conflicts.repeated.includes(positions[index]?.code ?? "")} {...form.register(`positions.${index}.code`)} /></td><td className="p-2"><Input aria-label={`${t("laborTemplate.jobTitle")} ${index + 1}`} {...form.register(`positions.${index}.jobTitle`)} /></td><td className="p-2"><Button variant="secondary" onClick={() => remove(index)}>{t("laborTemplate.remove")}</Button></td></tr>)}</tbody></table></div>
        <div className="flex flex-wrap gap-2"><Button variant="secondary" disabled={fields.length >= MAX_POSITIONS} onClick={() => append({ code: "", jobTitle: "" })}>{t("laborTemplate.addPosition")}</Button></div>
        <fieldset className="rounded-control border border-line bg-canvas p-3">
            <legend className="px-1 text-sm font-medium text-ink-900">{t("laborTemplate.bulkTitle")}</legend>
            <div className="grid gap-3 sm:grid-cols-[1fr_120px_1fr_auto]">
                <label className="text-xs text-ink-600">{t("laborTemplate.bulkFirstCode")}<Input value={bulk.firstCode} placeholder="1LNDTA006" onChange={event => setBulk({ ...bulk, firstCode: event.target.value.toLocaleUpperCase() })} /></label>
                <label className="text-xs text-ink-600">{t("laborTemplate.bulkCount")}<Input type="number" min="1" max={MAX_POSITIONS} value={bulk.count} onChange={event => setBulk({ ...bulk, count: event.target.value })} /></label>
                <label className="text-xs text-ink-600">{t("laborTemplate.jobTitle")}<Input value={bulk.jobTitle} placeholder="RECORTADOR" onChange={event => setBulk({ ...bulk, jobTitle: event.target.value })} /></label>
                <Button variant="secondary" className="self-end" disabled={!canBulk} onClick={addBulk}>{t("laborTemplate.bulkAdd")}</Button>
            </div>
            <p className="mt-2 text-xs text-ink-600">{bulkCodes.length ? t("laborTemplate.bulkPreview", { first: bulkCodes[0], last: bulkCodes[bulkCodes.length - 1], count: bulkCodes.length }) : t("laborTemplate.bulkHelp")}</p>
            {bulkConflicts.inOtherLines.length > 0 && <p role="status" className="mt-2 rounded-control border border-warning-border bg-warning-bg p-2 text-xs text-ink-900">{t("laborTemplate.bulkCodesTaken", { count: bulkConflicts.inOtherLines.length, lines: [...new Set(bulkConflicts.inOtherLines.map(item => item.line))].join(", ") })}</p>}
        </fieldset>
        <LaborClipboardPaste onApply={text => { const result = pasteLinePositions(text, MAX_POSITIONS - fields.length); if (result.positions.length) append(result.positions); return result }} />
        {conflicts.repeated.length > 0 && <p role="alert" className="text-sm text-danger">{t("laborTemplate.repeatedCodes", { codes: conflicts.repeated.join(", ") })}</p>}
        {conflicts.inOtherLines.length > 0 && <p role="status" className="rounded-control border border-warning-border bg-warning-bg p-3 text-sm text-ink-900">{t("laborTemplate.codesInOtherLines", { codes: conflicts.inOtherLines.map(item => `${item.code} (${item.line})`).join(", ") })}</p>}
        {!showMissingFields && Object.keys(errors).length > 0 && <p role="alert" className="text-sm text-danger">{t("laborTemplate.validationHelp")}</p>}
        <MissingFieldsNotice errors={errors} labels={{ code: t("laborTemplate.lineCode"), plantName: t("laborTemplate.plant"), displayName: t("laborTemplate.lineName"), shift: t("laborTemplate.shift"), positions: t("laborTemplate.positions") }}
            reasons={conflicts.repeated.length ? [t("laborTemplate.repeatedCodes", { codes: conflicts.repeated.join(", ") })] : []} show={showMissingFields} />
        <div className="flex justify-end"><Button type="submit" disabled={isSaving || conflicts.repeated.length > 0}>{t(isSaving ? "laborTemplate.saving" : "laborTemplate.saveLine")}</Button></div>
    </form>
}
