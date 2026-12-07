// ¿El usuario cambió algún campo? Usa dirtyFields (campo por campo) y no isDirty: react-hook-form recalcula isDirty
// comparando TODO el formulario con los valores iniciales, y un campo que se registra sin valor inicial (p. ej. una
// casilla o un número vacío) lo marca como "cambiado" sin que nadie escriba nada.
export function hasDirtyFields(dirtyFields: unknown): boolean {
    if (dirtyFields === true) return true
    if (Array.isArray(dirtyFields)) return dirtyFields.some(hasDirtyFields)
    if (dirtyFields && typeof dirtyFields === "object") return Object.values(dirtyFields).some(hasDirtyFields)
    return false
}
