import { useSessionExpiration } from "./useSessionExpiration"
import { useCallback, useMemo, useState } from "react"
import type { ReactNode } from "react"
import type { AuthUser } from "@/shared/auth/authUser.type"
import { clearAuthSession, readAuthSession, writeAuthSession } from "@/shared/auth/authStorage"
import { AUTH_SESSION_EXPIRED_EVENT } from "@/shared/auth/authEvents"
import { AuthContext } from "@/shared/auth/authContextValue"

export function AuthProvider({ children }: Readonly<{ children: ReactNode }>) {
    const [user, setUser] = useState<AuthUser | null>(() => readAuthSession()?.user ?? null)

    const logout = useCallback(() => {
        clearAuthSession()
        setUser(null)
    }, [])

    const resetExpiration = useSessionExpiration({ eventName: AUTH_SESSION_EXPIRED_EVENT, loginPath: "/admin/login", root: "/admin", logout })

    const login = useCallback((session: { token: string; user: AuthUser }) => {
        resetExpiration()
        writeAuthSession(session)
        setUser(session.user)
    }, [resetExpiration])

    const value = useMemo(
        () => ({ user, isAuthenticated: user !== null, login, logout }),
        [user, login, logout]
    )

    return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
