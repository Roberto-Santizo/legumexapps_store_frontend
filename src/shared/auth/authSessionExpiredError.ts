// The provider owns the single notification for an expired session.
export class AuthSessionExpiredError extends Error {
    readonly name = "AuthSessionExpiredError"
    readonly status = 401
}
