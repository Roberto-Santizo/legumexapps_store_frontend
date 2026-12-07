import { useEffect, useState } from "react"
import { useSearchParams } from "react-router-dom"

export function useOperationConfigurationSearch() {
    const [params, setParams] = useSearchParams()
    const search = params.get("search") ?? ""
    const requestedPage = Number(params.get("page") ?? 1)
    const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1
    const [searchInput, setSearchInput] = useState(search)
    useEffect(() => { setSearchInput(search) }, [search])
    useEffect(() => {
        if (searchInput.trim() === search) return
        const timer = setTimeout(() => setParams(previous => {
            const next = new URLSearchParams(previous)
            if (searchInput.trim()) next.set("search", searchInput.trim()); else next.delete("search")
            next.delete("page")
            return next
        }, { replace: true }), 400)
        return () => clearTimeout(timer)
    }, [searchInput, search, setParams])
    const setPage = (nextPage: number) => setParams(previous => {
        const next = new URLSearchParams(previous)
        if (nextPage > 1) next.set("page", String(nextPage)); else next.delete("page")
        return next
    })
    return { page, search, searchInput, setSearchInput, setPage, queryString: params.toString() }
}
