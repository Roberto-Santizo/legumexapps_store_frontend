// Keep these values aligned with the backend product feature.
export const FULFILLMENT_ROUTES = ["direct", "warehouse"] as const
export type FulfillmentRoute = (typeof FULFILLMENT_ROUTES)[number]
