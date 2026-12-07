import { useCallback, useEffect, useRef, useState } from "react"
import type { ReactNode } from "react"
import { useTranslation } from "react-i18next"
import { ConfirmContext } from "@/shared/hook/useConfirm"
import type { ConfirmOptions } from "@/shared/hook/useConfirm"
import { Modal } from "@/shared/component/modal.component"
import { Button } from "@/shared/component/button.component"

type Request = { id: number; options: ConfirmOptions; resolve: (accepted: boolean) => void }

function ConfirmDialog({ options, onResult }: Readonly<{ options: ConfirmOptions; onResult: (accepted: boolean) => void }>) {
    const { t } = useTranslation()
    const cancelRef = useRef<HTMLButtonElement>(null)
    return <Modal title={options.title} onClose={() => onResult(false)} scrollBody initialFocusRef={cancelRef}>
        <p className="mb-5 break-words text-sm text-ink-900">{options.message}</p>
        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <Button ref={cancelRef} type="button" variant="secondary" onClick={() => onResult(false)}>{t("common.cancel")}</Button>
            <Button type="button" variant={options.tone === "danger" ? "danger" : "primary"}
                onClick={() => onResult(true)}>{options.confirmLabel ?? t("common.confirm")}</Button>
        </div>
    </Modal>
}

// One root provider serves admin and representative screens. Concurrent requests share a single dialog.
export function ConfirmProvider({ children }: Readonly<{ children: ReactNode }>) {
    const [requests, setRequests] = useState<Request[]>([])
    const resolvers = useRef(new Set<Request["resolve"]>())
    const sequence = useRef(0)
    const confirm = useCallback((options: ConfirmOptions) => new Promise<boolean>(resolve => {
        resolvers.current.add(resolve)
        const request = { id: ++sequence.current, options, resolve }
        setRequests(previous => [...previous, request])
    }), [])
    useEffect(() => {
        const pending = resolvers.current
        return () => { pending.forEach(resolve => resolve(false)); pending.clear() }
    }, [])
    const active = requests[0]
    const settle = (accepted: boolean) => {
        if (!active || !resolvers.current.delete(active.resolve)) return
        active.resolve(accepted)
        setRequests(previous => previous.filter(request => request.id !== active.id))
    }
    return <ConfirmContext.Provider value={confirm}>
        {children}
        {active && <ConfirmDialog key={active.id} options={active.options} onResult={settle} />}
    </ConfirmContext.Provider>
}
