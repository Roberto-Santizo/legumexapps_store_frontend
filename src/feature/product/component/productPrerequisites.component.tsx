import { useQuery } from "@tanstack/react-query"
import { useTranslation } from "react-i18next"
import { Link } from "react-router-dom"
import { getCategoriesAPI } from "@/feature/category/api/category.api"
import { getSubCategoriesAPI } from "@/feature/category/api/subCategory.api"
import { getClientsAPI } from "@/feature/client/api/client.api"

// Un producto necesita categoría, subcategoría y cliente: si falta alguno se avisa ANTES de llenar el formulario,
// con enlace a dónde crearlo (mismas consultas que los selectores, así no se pide nada dos veces).
export function ProductPrerequisites() {
    const { t } = useTranslation()
    const categories = useQuery({ queryKey: ["categories"], queryFn: getCategoriesAPI })
    const subCategories = useQuery({ queryKey: ["subCategories"], queryFn: getSubCategoriesAPI })
    const clients = useQuery({ queryKey: ["clients"], queryFn: getClientsAPI })
    const missing = [
        { key: "category", query: categories, to: "/admin/categories/create" },
        { key: "subCategory", query: subCategories, to: "/admin/sub-categories/create" },
        { key: "client", query: clients, to: "/admin/clients/create" },
    ].filter(item => item.query.isSuccess && !(item.query.data?.data ?? []).some(row => row.isActive))
    if (!missing.length) return null
    return <div role="status" className="mb-5 rounded-control border border-warning-border bg-warning-bg p-3 text-sm text-ink-900">
        <p className="font-medium">{t("product.prerequisites.title")}</p>
        <ul className="mt-1 list-disc pl-5">{missing.map(item => <li key={item.key}>
            <Link to={item.to} className="inline-block py-1 font-medium underline">{t(`product.prerequisites.${item.key}`)}</Link>
        </li>)}</ul>
    </div>
}
