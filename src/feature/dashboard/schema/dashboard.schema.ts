import { z } from "zod"

// totalRevenue = precio final aprobado al cliente; totalCost = costo interno de todo lo guardado; las
// cotizaciones pendientes de aprobación suman costo, no precio (decisión del dueño, 2026-11-30).
const dashboardOverviewSchema = z.object({
    totalQuotes: z.number(),
    approvedQuotes: z.number(),
    pendingQuotes: z.number(),
    totalRevenue: z.number(),
    totalCost: z.number(),
    totalProfit: z.number(),
    totalPallets: z.number(),
    totalUnits: z.number(),
    uniqueSalespeople: z.number(),
    averageQuoteValue: z.number(),
})

const dashboardTrendPointSchema = z.object({
    bucketStart: z.string(),
    count: z.number(),
    revenue: z.number(),
    cost: z.number(),
})

const dashboardTopProductSchema = z.object({
    productId: z.number().int().nullable(),
    productDisplayName: z.string(),
    quoteCount: z.number(),
    totalUnits: z.number(),
    totalPallets: z.number(),
    totalRevenue: z.number(),
    totalCost: z.number(),
})

// Autor: un representante o, con isAdmin, el usuario staff que guardó desde el cotizador del admin.
const dashboardTopSalespersonSchema = z.object({
    salespersonId: z.number().int().nullable(),
    userId: z.number().int().nullable(),
    isAdmin: z.boolean(),
    name: z.string(),
    companyName: z.string().nullable(),
    email: z.string().nullable(),
    quoteCount: z.number(),
    totalPallets: z.number(),
    totalRevenue: z.number(),
    totalCost: z.number(),
})

const dashboardTopRawMaterialSchema = z.object({
    rawMaterialId: z.number().int(),
    displayName: z.string(),
    quoteCount: z.number(),
    totalCost: z.number(),
})

export const dashboardSummarySchema = z.object({
    range: z.object({
        startDate: z.string().nullable(),
        endDate: z.string().nullable(),
    }),
    overview: dashboardOverviewSchema,
    trend: z.array(dashboardTrendPointSchema),
    trendGranularity: z.enum(["day", "week"]),
    // Ordenado por valor cotizado (backend); alimenta la lista y la dona de participación.
    topProducts: z.array(dashboardTopProductSchema),
    topSalespeople: z.array(dashboardTopSalespersonSchema),
    topRawMaterials: z.array(dashboardTopRawMaterialSchema),
})

export type DashboardOverview = z.infer<typeof dashboardOverviewSchema>
export type DashboardTrendPoint = z.infer<typeof dashboardTrendPointSchema>
export type DashboardTopProduct = z.infer<typeof dashboardTopProductSchema>
