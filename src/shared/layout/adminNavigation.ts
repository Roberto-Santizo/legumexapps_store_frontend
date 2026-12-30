import type { LucideIcon } from "lucide-react"
import { Boxes, Calculator, ClipboardCheck, Carrot, FlaskConical, ClipboardList, Cog, Factory, Contact, FileClock, FolderTree, LayoutDashboard, Layers, MapPin, Package, PackageOpen, Ruler, ShieldCheck, ShoppingBag, GlassWater, UserCog, Users, Wheat, Gauge, FileSpreadsheet } from "lucide-react"

export type NavItem = {
    url: string
    labelKey: string
    icon: LucideIcon
    permission: string | string[]
}

type NavGroup = {
    id: string
    labelKey: string
    items: NavItem[]
}

export const DASHBOARD_ITEM: NavItem = { url: "/admin/dashboard", labelKey: "dashboard.title", icon: LayoutDashboard, permission: "dashboard:view" }

export const NAV_GROUPS: NavGroup[] = [
    {
        id: "quotes",
        labelKey: "nav.groups.quotes",
        items: [
            { url: "/admin/quotes", labelKey: "adminQuote.list.title", icon: ClipboardList, permission: ["quotes:view", "customQuotes:view"] },
            { url: "/admin/quote-reviews", labelKey: "quoteReview.list.title", icon: ClipboardCheck, permission: "quotes:review" },
            { url: "/admin/quote-drafts", labelKey: "quoteDraft.list.title", icon: FileClock, permission: "quoteDrafts:view" },
            { url: "/admin/quotes/calculator", labelKey: "adminQuoteCalculator.title", icon: Calculator, permission: "quotes:calculate" },
        ],
    },
    {
        id: "production",
        labelKey: "nav.groups.production",
        items: [
            { url: "/admin/line-capacities", labelKey: "lineCapacity.title", icon: Gauge, permission: "transformationSettings:view" },
            { url: "/admin/raw-material-sources", labelKey: "unprocessedRawMaterial.title", icon: Wheat, permission: "rawMaterialTransformations:view" },
            { url: "/admin/raw-material-transformations", labelKey: "rawMaterialTransformation.navTitle", icon: Factory, permission: "rawMaterialTransformations:view" },
            { url: "/admin/labor-templates", labelKey: "laborTemplate.title", icon: Users, permission: "laborTemplates:view" },
            { url: "/admin/processing-costs", labelKey: "processingCost.list.title", icon: Cog, permission: "processingCosts:view" },
            { url: "/admin/production-import", labelKey: "productionImport.navTitle", icon: FileSpreadsheet, permission: "transformationSettings:create" },
        ],
    },
    {
        id: "catalog",
        labelKey: "nav.groups.catalog",
        items: [
            { url: "/admin/products", labelKey: "product.list.title", icon: ShoppingBag, permission: "products:view" },
            { url: "/admin/juices", labelKey: "juice.title", icon: GlassWater, permission: "juices:view" },
            { url: "/admin/categories", labelKey: "category.list.title", icon: FolderTree, permission: "categories:view" },
            { url: "/admin/sub-categories", labelKey: "subCategory.list.title", icon: Layers, permission: "subCategories:view" },
            { url: "/admin/raw-materials", labelKey: "rawMaterial.list.title", icon: Carrot, permission: "rawMaterials:view" },
            { url: "/admin/ingredients", labelKey: "ingredient.list.title", icon: FlaskConical, permission: "ingredients:view" },
            { url: "/admin/presentations", labelKey: "presentation.list.title", icon: PackageOpen, permission: "presentations:view" },
            { url: "/admin/units", labelKey: "unit.list.title", icon: Ruler, permission: "units:view" },
            { url: "/admin/destinations", labelKey: "destination.list.title", icon: MapPin, permission: "destinations:view" },
        ],
    },
    {
        id: "packaging",
        labelKey: "nav.groups.packaging",
        items: [
            { url: "/admin/packagings", labelKey: "packaging.list.title", icon: Package, permission: "packagings:view" },
            { url: "/admin/packaging-groups", labelKey: "packagingGroup.title", icon: Layers, permission: "packagingGroups:view" },
            { url: "/admin/generic-packaging", labelKey: "genericPackaging.title", icon: PackageOpen, permission: "genericPackaging:view" },
            { url: "/admin/pallet-kit", labelKey: "palletKit.title", icon: Boxes, permission: "palletKit:view" },
        ],
    },
    {
        id: "administration",
        labelKey: "nav.groups.administration",
        items: [
            { url: "/admin/clients", labelKey: "client.list.title", icon: Contact, permission: "clients:view" },
            { url: "/admin/salespeople", labelKey: "salesperson.list.title", icon: Users, permission: "salespeople:view" },
            { url: "/admin/users", labelKey: "user.list.title", icon: UserCog, permission: "users:view" },
            { url: "/admin/roles", labelKey: "role.list.title", icon: ShieldCheck, permission: "roles:view" },
        ],
    },
]

export function getLayoutTitleKey(pathname: string): string | undefined {
    if (pathname === "/admin/custom-quotes" || pathname.startsWith("/admin/custom-quotes/")) return "adminQuote.list.title"
    // Tipo de cambio compartido: página propia enlazada desde Transformación de MP y Rendimientos (no va en el menú).
    if (pathname === "/admin/exchange-rate") return "transformationOperation.rateTitle"
    return [DASHBOARD_ITEM, ...NAV_GROUPS.flatMap(group => group.items)]
        .filter(item => pathname === item.url || pathname.startsWith(`${item.url}/`))
        .sort((a, b) => b.url.length - a.url.length)[0]?.labelKey
}
