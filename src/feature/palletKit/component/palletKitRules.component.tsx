import { useState } from "react"
import { useTranslation } from "react-i18next"
import type { PalletKit } from "../schema/palletKit.schema"
import { Button } from "@/shared/component/button.component"
import { Card } from "@/shared/component/card.component"
import { Select } from "@/shared/component/select.component"
import { Table, TableBody, TableContainer, TableHead, TableRow, Td, Th } from "@/shared/component/table.component"
import { statusPillClassName } from "@/shared/utils/statusPillClassName"

type Override = { clientId: number; packagingId: number }
type Rules = { defaultPackagingId: number; overrides: Override[] }
type Props = { kit: PalletKit; clients: { id: number; name: string }[]; canEdit: boolean; busy: boolean; onSave: (rules: Rules) => void }

// "Tarima por cliente": tabla de REGLAS VIGENTES (lo guardado, visible para todos) y, para quien edita, los
// cambios pendientes marcados en la misma tabla hasta guardarlos.
export function PalletKitRules({ kit, clients, canEdit, busy, onSave }: Readonly<Props>) {
    const { t } = useTranslation()
    const saved = kit.palletRules ?? { defaultPackagingId: null, overrides: [] }
    const [defaultId, setDefaultId] = useState(saved.defaultPackagingId?.toString() ?? "")
    const [overrides, setOverrides] = useState<Override[]>(saved.overrides.map(({ clientId, packagingId }) => ({ clientId, packagingId })))
    const [clientId, setClientId] = useState("")
    const [packagingId, setPackagingId] = useState("")
    const pallets = kit.types.find(part => part.type === "TARIMA")?.materials ?? []

    const palletName = (id: number | null | undefined) => id == null ? "-" : pallets.find(p => p.id === id)?.displayName ?? `#${id}`
    const clientName = (id: number) => clients.find(c => c.id === id)?.name ?? saved.overrides.find(row => row.clientId === id)?.clientName ?? `#${id}`
    const savedFor = (id: number) => saved.overrides.find(row => row.clientId === id)

    const defaultChanged = (saved.defaultPackagingId?.toString() ?? "") !== defaultId
    // Filas a mostrar: las guardadas (quitadas o cambiadas se marcan) y las nuevas.
    const rows = [
        ...saved.overrides.map(row => {
            const draft = overrides.find(item => item.clientId === row.clientId)
            return { clientId: row.clientId, packagingId: draft?.packagingId ?? row.packagingId, state: !draft ? "removed" : draft.packagingId !== row.packagingId ? "changed" : "saved" } as const
        }),
        ...overrides.filter(row => !savedFor(row.clientId)).map(row => ({ ...row, state: "new" as const })),
    ]
    const dirty = defaultChanged || rows.some(row => row.state !== "saved")
    const valid = !!defaultId && overrides.every(row => pallets.some(p => p.id === row.packagingId) && row.packagingId !== Number(defaultId))
    const options = <><option value="">{t("palletKit.choose")}</option>{pallets.map(p => <option key={p.id} value={p.id}>{p.displayName} · {p.code}</option>)}</>

    function discard() {
        setDefaultId(saved.defaultPackagingId?.toString() ?? "")
        setOverrides(saved.overrides.map(({ clientId: id, packagingId: pallet }) => ({ clientId: id, packagingId: pallet })))
    }
    const badge = (state: "saved" | "new" | "changed" | "removed") => state === "saved" ? null
        : <span className={`ml-2 ${statusPillClassName(state === "removed" ? "danger" : "warning")}`}>{t(`palletKit.rules.state.${state}`)}</span>

    return <Card className="mt-6">
        <h2 className="text-lg font-semibold text-ink-900">{t("palletKit.rules.title")}</h2>
        <p className="mt-1 mb-4 max-w-3xl text-sm text-ink-600">{t("palletKit.rules.hint")}</p>

        <h3 className="mb-2 font-semibold text-ink-900">{t("palletKit.rules.current")}</h3>
        <TableContainer className="mb-4">
            <Table>
                <TableHead><TableRow>
                    <Th>{t("palletKit.rules.client")}</Th>
                    <Th>{t("palletKit.rules.palletColumn")}</Th>
                    {canEdit && <Th>{t("common.actions")}</Th>}
                </TableRow></TableHead>
                <TableBody>
                    <TableRow>
                        <Td><span className="font-medium">{t("palletKit.rules.everyone")}</span><span className="block text-xs text-ink-600">{t("palletKit.rules.default")}</span></Td>
                        <Td>{saved.defaultPackagingId == null && !defaultChanged
                            ? <span className="text-warning-fg">{t("palletKit.rules.noDefault")}</span>
                            : <>{palletName(defaultChanged ? Number(defaultId) || null : saved.defaultPackagingId)}{defaultChanged && <span className={`ml-2 ${statusPillClassName("warning")}`}>{t("palletKit.rules.state.changed")}</span>}</>}</Td>
                        {canEdit && <Td />}
                    </TableRow>
                    {rows.map(row => <TableRow key={row.clientId} className={row.state === "removed" ? "opacity-60" : ""}>
                        <Td className={row.state === "removed" ? "line-through" : ""}>{clientName(row.clientId)}</Td>
                        <Td><span className={row.state === "removed" ? "line-through" : ""}>{palletName(row.packagingId)}</span>{badge(row.state)}</Td>
                        {canEdit && <Td>{row.state === "removed"
                            ? <Button variant="secondary" disabled={busy} onClick={() => setOverrides(list => [...list, { clientId: row.clientId, packagingId: savedFor(row.clientId)!.packagingId }])}>{t("palletKit.rules.undo")}</Button>
                            : <Button variant="secondary" disabled={busy} onClick={() => setOverrides(list => list.filter(item => item.clientId !== row.clientId))}>{t("palletKit.rules.remove")}</Button>}</Td>}
                    </TableRow>)}
                    {rows.length === 0 && <TableRow><Td colSpan={canEdit ? 3 : 2} className="text-sm text-ink-600">{t("palletKit.rules.noExceptions")}</Td></TableRow>}
                </TableBody>
            </Table>
        </TableContainer>

        {canEdit && <>
            {dirty && <p role="status" className="mb-4 rounded-lg border border-warning-border bg-warning-bg p-3 text-sm text-warning-fg">{t("palletKit.rules.unsaved")}</p>}
            <div className="rounded-panel border border-line p-4">
                <h3 className="mb-3 font-semibold text-ink-900">{t("palletKit.rules.editTitle")}</h3>
                <label htmlFor="kit-default-pallet" className="block text-sm font-medium">{t("palletKit.rules.default")}</label>
                <Select id="kit-default-pallet" value={defaultId} disabled={busy} onChange={e => setDefaultId(e.target.value)}>{options}</Select>
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                    <div><label htmlFor="kit-rule-client" className="block text-sm font-medium">{t("palletKit.rules.client")}</label>
                        <Select id="kit-rule-client" value={clientId} disabled={busy} onChange={e => setClientId(e.target.value)}><option value="">{t("palletKit.rules.chooseClient")}</option>{clients.filter(c => !overrides.some(r => r.clientId === c.id)).map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</Select></div>
                    <div><label htmlFor="kit-rule-pallet" className="block text-sm font-medium">{t("palletKit.rules.pallet")}</label>
                        <Select id="kit-rule-pallet" value={packagingId} disabled={busy} onChange={e => setPackagingId(e.target.value)}>{options}</Select></div>
                </div>
                {!!packagingId && packagingId === defaultId && <p className="mt-2 text-sm text-ink-600">{t("palletKit.rules.sameAsDefault")}</p>}
                <div className="mt-4 flex flex-wrap gap-3">
                    <Button variant="secondary" disabled={busy || !clientId || !packagingId || packagingId === defaultId} onClick={() => { setOverrides(list => [...list.filter(r => r.clientId !== Number(clientId)), { clientId: Number(clientId), packagingId: Number(packagingId) }]); setClientId(""); setPackagingId("") }}>{t("palletKit.rules.add")}</Button>
                    <Button disabled={busy || !valid || !dirty} onClick={() => onSave({ defaultPackagingId: Number(defaultId), overrides })}>{t("palletKit.rules.save")}</Button>
                    {dirty && <Button variant="secondary" disabled={busy} onClick={discard}>{t("palletKit.rules.discard")}</Button>}
                </div>
            </div>
        </>}
    </Card>
}
