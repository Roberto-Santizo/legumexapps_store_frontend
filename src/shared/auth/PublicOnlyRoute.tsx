import { loginReturnPath } from "./authRedirect"
import type { ReactNode } from "react"
import { Navigate, useLocation } from "react-router-dom"
import { useAuth } from "@/shared/auth/useAuth"

export function PublicOnlyRoute({ children }: Readonly<{ children: ReactNode }>) {
    const { isAuthenticated } = useAuth()

    const location = useLocation()

    if (isAuthenticated) {
        return <Navigate to={loginReturnPath(location.search, (location.state as { from?: unknown })?.from, "/admin")} replace />
    }

    return children
}
