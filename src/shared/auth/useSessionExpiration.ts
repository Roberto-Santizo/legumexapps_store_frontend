import { useCallback, useEffect, useRef } from "react"
import { useQueryClient } from "@tanstack/react-query"
import { useLocation, useNavigate } from "react-router-dom"
import { useTranslation } from "react-i18next"
import { toast } from "sonner"
import { authLoginUrl } from "./authRedirect"
import type { AuthRoot } from "./authRedirect"

type Options = { eventName: string; loginPath: string; root: AuthRoot; logout: () => void }

export function useSessionExpiration({ eventName, loginPath, root, logout }: Options): () => void {
    const queryClient = useQueryClient()
    const navigate = useNavigate()
    const location = useLocation()
    const { t } = useTranslation()
    const expired = useRef(false)
    useEffect(() => {
        const expire = () => {
            if (expired.current) return
            expired.current = true
            // Cancel first, then clear synchronously; logout/navigation must not wait for a request.
            void queryClient.cancelQueries().catch(() => {})
            queryClient.clear()
            logout()
            toast.error(t("auth.sessionExpired"), { id: `session-expired:${root}` })
            navigate(authLoginUrl(loginPath, root, location.pathname + location.search + location.hash), { replace: true })
        }
        window.addEventListener(eventName, expire)
        return () => window.removeEventListener(eventName, expire)
    }, [eventName, loginPath, root, logout, queryClient, navigate, location.pathname, location.search, location.hash, t])
    return useCallback(() => { expired.current = false }, [])
}
