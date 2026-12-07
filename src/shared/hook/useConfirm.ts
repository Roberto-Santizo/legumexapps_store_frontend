import { createContext, useContext } from "react"

export type ConfirmOptions = {
    title: string
    message: string
    confirmLabel?: string
    tone?: "danger" | "default"
}
type Confirm = (options: ConfirmOptions) => Promise<boolean>

export const ConfirmContext = createContext<Confirm | null>(null)

export function useConfirm(): Confirm {
    const confirm = useContext(ConfirmContext)
    if (!confirm) throw new Error("useConfirm must be used within ConfirmProvider")
    return confirm
}
