import { isObsoleteAuthResponse } from "./authResponse"
import { AuthSessionExpiredError } from "@/shared/auth/authSessionExpiredError"
import axios from "axios"
import i18n from "@/shared/i18n/i18n"
import { readAuthSession } from "@/shared/auth/authStorage"
import { emitAuthSessionExpired } from "@/shared/auth/authEvents"

const LOGIN_ENDPOINT = "/login"

const api = axios.create({
    baseURL: import.meta.env.VITE_BASE_URL,
})

api.interceptors.request.use((config) => {
    config.headers["Accept-Language"] = i18n.language

    const token = readAuthSession()?.token
    if (token) {
        config.headers.Authorization = `Bearer ${token}`
    }

    return config
})

api.interceptors.response.use(
    (response) => {
        if (response.config.url !== LOGIN_ENDPOINT && isObsoleteAuthResponse(response.config.headers?.Authorization, readAuthSession()?.token)) {
            return Promise.reject(new AuthSessionExpiredError(i18n.t("auth.sessionExpired")))
        }
        return response
    },
    (error) => {
        const isLoginRequest = error.config?.url === LOGIN_ENDPOINT
        if (error.response?.status === 401 && !isLoginRequest) {
            if (!isObsoleteAuthResponse(error.config?.headers?.Authorization, readAuthSession()?.token)) emitAuthSessionExpired()
            return Promise.reject(new AuthSessionExpiredError(i18n.t("auth.sessionExpired")))
        }
        return Promise.reject(error)
    }
)

export default api
