import { loginReturnPath } from "../authRedirect"
import type { ReactNode } from "react"
import { Navigate, useLocation } from "react-router-dom"
import { useSalespersonAuth } from "@/shared/auth/salesperson/useSalespersonAuth"

export function SalespersonPublicOnlyRoute({ children }: Readonly<{ children: ReactNode }>) {
    const { isAuthenticated } = useSalespersonAuth()

    const location = useLocation()

    if (isAuthenticated) {
        return <Navigate to={loginReturnPath(location.search, (location.state as { from?: unknown })?.from, "/solicitud")} replace />
    }

    return children
}
