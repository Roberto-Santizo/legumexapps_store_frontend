import { isObsoleteAuthResponse } from "./authResponse"
import { AuthSessionExpiredError } from "@/shared/auth/authSessionExpiredError"
import axios from "axios"
import i18n from "@/shared/i18n/i18n"
import { readSalespersonAuthSession } from "@/shared/auth/salesperson/salespersonAuthStorage"
import { emitSalespersonSessionExpired } from "@/shared/auth/salesperson/salespersonAuthEvents"

const SALESPERSON_LOGIN_ENDPOINT = "/salesperson-login"

const salespersonApi = axios.create({
    baseURL: import.meta.env.VITE_BASE_URL,
})

salespersonApi.interceptors.request.use((config) => {
    config.headers["Accept-Language"] = i18n.language

    const token = readSalespersonAuthSession()?.token
    if (token) {
        config.headers.Authorization = `Bearer ${token}`
    }

    return config
})

salespersonApi.interceptors.response.use(
    (response) => {
        if (response.config.url !== SALESPERSON_LOGIN_ENDPOINT && isObsoleteAuthResponse(response.config.headers?.Authorization, readSalespersonAuthSession()?.token)) {
            return Promise.reject(new AuthSessionExpiredError(i18n.t("auth.sessionExpired")))
        }
        return response
    },
    (error) => {
        const isLoginRequest = error.config?.url === SALESPERSON_LOGIN_ENDPOINT
        if (error.response?.status === 401 && !isLoginRequest) {
            if (!isObsoleteAuthResponse(error.config?.headers?.Authorization, readSalespersonAuthSession()?.token)) emitSalespersonSessionExpired()
            return Promise.reject(new AuthSessionExpiredError(i18n.t("auth.sessionExpired")))
        }
        return Promise.reject(error)
    }
)

export default salespersonApi
