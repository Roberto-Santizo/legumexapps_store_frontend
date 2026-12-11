import { useState } from "react"
import { useTranslation } from "react-i18next"
import { AlertTriangle, Plus, Trash2 } from "lucide-react"
import type { PalletKitEntry, PalletKitMaterial, PalletRules } from "../schema/palletKit.schema"
import { Card } from "@/shared/component/card.component"
import { Input } from "@/shared/component/input.component"
import { Select } from "@/shared/component/select.component"
import { Button } from "@/shared/component/button.component"
import { formatCurrency } from "@/shared/format/currency"

type Props = {
    type: PalletKitMaterial["materialType"]
    materials: PalletKitEntry[]
    candidates: PalletKitMaterial[]
    canEdit: boolean
    automaticPallet?: boolean
    // Solo Tarima: para mostrar en cada tarima si es la predeterminada o a qué clientes aplica.
    palletRules?: PalletRules
    busy: boolean
    onAdd: (packagingId: number) => void
    onRemove: (material: PalletKitEntry) => void
    onQuantity: (material: PalletKitEntry, quantityPerPallet: number) => void
}

// Positive with at most two decimals, the same rule the backend applies.
const validQuantity = (value: number) => Number.isFinite(value) && value > 0 && value <= 99999999.99 && Math.abs(value * 100 - Math.round(value * 100)) < 0.000001

// Quantity per pallet of one kit material: set here and nowhere else; quotes only read it.
function KitQuantity({ material, type, canEdit, busy, onSave }: Readonly<{ material: PalletKitEntry; type: PalletKitMaterial["materialType"]; canEdit: boolean; busy: boolean; onSave: (value: number) => void }>) {
    const { t } = useTranslation()
    const [draft, setDraft] = useState(String(material.kitQuantityPerPallet))
    const value = Number(draft)
    const changed = draft.trim() !== "" && value !== material.kitQuantityPerPallet
    const invalid = draft.trim() === "" || !validQuantity(value)
    const unit = t(type === "STRETCH" ? "palletKit.metersPerPallet" : "palletKit.unitsPerPallet")
    if (!canEdit) return <span className="block text-xs text-ink-700">{t("palletKit.quantityLabel")}: <span className="font-semibold">{material.kitQuantityPerPallet}</span> {unit}</span>
    return <span className="mt-2 flex flex-wrap items-center gap-2">
        <label htmlFor={`kit-quantity-${material.id}`} className="text-xs font-medium text-ink-700">{t("palletKit.quantityLabel")}</label>
        <Input id={`kit-quantity-${material.id}`} type="number" inputMode="decimal" min="0.01" step="0.01" value={draft} hasError={invalid} disabled={busy} className="max-w-28 text-sm"
            aria-invalid={invalid} onChange={event => setDraft(event.target.value)} />
        <span className="text-xs text-ink-600">{unit}</span>
        {changed && <Button variant="secondary" disabled={busy || invalid} onClick={() => onSave(value)}>{t("palletKit.saveQuantity")}</Button>}
        {invalid && <span role="alert" className="basis-full text-xs text-danger">{t("palletKit.invalidQuantity")}</span>}
    </span>
}

// One kit type: its fixed quantity per pallet and its materials (several = the representative chooses one).
export function PalletKitTypeCard({ type, materials, candidates, canEdit, busy, onAdd, onRemove, onQuantity, automaticPallet, palletRules }: Readonly<Props>) {
    const { t } = useTranslation()
    const [selected, setSelected] = useState("")
    return <Card className={materials.length ? "" : "border-warning-border bg-warning-bg"}>
        <div className="mb-4">
            <h2 className="text-lg font-semibold text-ink-900">{t(`packaging.consumption.types.${type}`)}</h2>
            <p className="text-sm text-ink-600">{t(`palletKit.quantity.${type}`)}</p>
        </div>
        {!materials.length && <p className="mb-4 flex items-center gap-2 text-sm font-medium text-warning-fg"><AlertTriangle size={16} aria-hidden="true" />{t("palletKit.empty")}</p>}
        <ul className="mb-4 space-y-2">
            {materials.map(material => <li key={material.id} className="flex items-center justify-between gap-3 rounded-xl bg-canvas p-3 text-sm">
                <span className="min-w-0">
                    <span className="block break-words font-medium text-ink-900">{material.displayName}</span>
                    <span className="block text-ink-600">{material.code} · {formatCurrency(material.unitCost)}{type === "STRETCH" ? ` ${t("palletKit.perMeter")}` : ""}</span>
                    <span className="block text-xs text-ink-600">{t("palletKit.perPallet", { value: formatCurrency(Number(material.unitCost) * material.kitQuantityPerPallet) })}</span>
                    <KitQuantity key={material.kitQuantityPerPallet} material={material} type={type} canEdit={canEdit} busy={busy} onSave={value => onQuantity(material, value)} />
                    {palletRules && palletRules.defaultPackagingId === material.id && <span className="mt-1 block text-xs font-medium text-success">{t("palletKit.rules.usedByDefault")}</span>}
                    {palletRules && palletRules.overrides.some(row => row.packagingId === material.id) && <span className="mt-1 block text-xs font-medium text-focus">
                        {t("palletKit.rules.usedBy", { clients: palletRules.overrides.filter(row => row.packagingId === material.id).map(row => row.clientName ?? `#${row.clientId}`).join(", ") })}</span>}
                </span>
                {canEdit && <button type="button" disabled={busy} aria-label={t("palletKit.remove", { name: material.displayName })} onClick={() => onRemove(material)}
                    className="flex size-11 shrink-0 items-center justify-center rounded-control text-danger transition-colors hover:bg-danger-bg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus disabled:opacity-40"><Trash2 size={18} aria-hidden="true" /></button>}
            </li>)}
        </ul>
        {materials.length > 1 && <p className="mb-4 text-xs font-medium text-focus">{t(automaticPallet ? "palletKit.rules.automatic" : "palletKit.chosen")}</p>}
        {canEdit && <div className="flex flex-col gap-2">
            <label htmlFor={`kit-add-${type}`} className="sr-only">{t("palletKit.add")}</label>
            <Select id={`kit-add-${type}`} value={selected} disabled={busy || !candidates.length} onChange={event => setSelected(event.target.value)}>
                <option value="">{t(candidates.length ? "palletKit.choose" : "palletKit.noCandidates")}</option>
                {candidates.map(material => <option key={material.id} value={material.id}>{material.displayName} · {material.code}</option>)}
            </Select>
            <Button variant="secondary" className="shrink-0" disabled={busy || !selected} onClick={() => { onAdd(Number(selected)); setSelected("") }}><Plus size={16} aria-hidden="true" />{t("palletKit.add")}</Button>
        </div>}
    </Card>
}
