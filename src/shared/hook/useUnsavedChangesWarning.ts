import { useEffect } from "react"
import { useTranslation } from "react-i18next"
import { useNavigate } from "react-router-dom"
import { useConfirm } from "@/shared/hook/useConfirm"

type NavigationClick = Pick<MouseEvent, "button" | "ctrlKey" | "metaKey" | "shiftKey" | "altKey" | "defaultPrevented">

export function shouldConfirmNavigation(event: NavigationClick, anchor: HTMLAnchorElement, currentLocation: Pick<Location, "href">): boolean {
    if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey
        || anchor.target.toLowerCase() === "_blank" || anchor.hasAttribute("download")) return false
    try {
        const current = new URL(currentLocation.href)
        const next = new URL(anchor.href, current)
        return next.origin === current.origin && (next.pathname !== current.pathname || next.search !== current.search)
    } catch {
        return false
    }
}

// Browser Back is not intercepted: BrowserRouter does not provide a data-router blocker.
export function useUnsavedChangesWarning(when: boolean) {
    const { t } = useTranslation()
    const navigate = useNavigate()
    const confirm = useConfirm()
    useEffect(() => {
        if (!when) return
        let active = true, pending = false
        const beforeUnload = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = "" }
        const click = (event: MouseEvent) => {
            const anchor = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>("a[href]") : null
            if (!anchor || !shouldConfirmNavigation(event, anchor, window.location)) return
            event.preventDefault()
            event.stopPropagation()
            if (pending) return
            const target = new URL(anchor.href, window.location.href)
            pending = true
            void confirm({ title: t("common.unsavedChangesTitle"), message: t("common.unsavedChanges"), confirmLabel: t("common.leave"), tone: "danger" }).then(accepted => {
                pending = false
                if (accepted && active) navigate(target.pathname + target.search + target.hash)
            })
        }
        window.addEventListener("beforeunload", beforeUnload)
        document.addEventListener("click", click, true)
        return () => {
            active = false
            window.removeEventListener("beforeunload", beforeUnload)
            document.removeEventListener("click", click, true)
        }
    }, [when, t, navigate, confirm])
}
