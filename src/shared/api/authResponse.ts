export function isObsoleteAuthResponse(authorization: unknown, currentToken: string | undefined): boolean {
    return typeof authorization === "string" && authorization.startsWith("Bearer ") && authorization !== `Bearer ${currentToken}`
}
