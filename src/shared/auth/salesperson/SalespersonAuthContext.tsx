import { useSessionExpiration } from "../useSessionExpiration"
import { useCallback, useMemo, useState } from "react"
import type { ReactNode } from "react"
import type { SalespersonAuthUser } from "@/shared/auth/salesperson/salespersonAuthUser.type"
import {
    clearSalespersonAuthSession,
    readSalespersonAuthSession,
    writeSalespersonAuthSession,
} from "@/shared/auth/salesperson/salespersonAuthStorage"
import { SALESPERSON_SESSION_EXPIRED_EVENT } from "@/shared/auth/salesperson/salespersonAuthEvents"
import { SalespersonAuthContext } from "@/shared/auth/salesperson/salespersonAuthContextValue"

export function SalespersonAuthProvider({ children }: Readonly<{ children: ReactNode }>) {
    const [salesperson, setSalesperson] = useState<SalespersonAuthUser | null>(
        () => readSalespersonAuthSession()?.salesperson ?? null
    )

    const logout = useCallback(() => {
        clearSalespersonAuthSession()
        setSalesperson(null)
    }, [])

    const resetExpiration = useSessionExpiration({ eventName: SALESPERSON_SESSION_EXPIRED_EVENT, loginPath: "/iniciar-sesion", root: "/solicitud", logout })

    const login = useCallback((session: { token: string; salesperson: SalespersonAuthUser }) => {
        resetExpiration()
        writeSalespersonAuthSession(session)
        setSalesperson(session.salesperson)
    }, [resetExpiration])

    const value = useMemo(
        () => ({ salesperson, isAuthenticated: salesperson !== null, login, logout }),
        [salesperson, login, logout]
    )

    return <SalespersonAuthContext.Provider value={value}>{children}</SalespersonAuthContext.Provider>
}
