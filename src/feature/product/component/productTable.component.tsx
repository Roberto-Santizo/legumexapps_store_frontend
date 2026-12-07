import { permanentlyDeleteProductAPI } from "../api/product.api"
import { PermanentDeleteButton } from "@/shared/component/permanentDeleteButton.component"
import { useTranslation } from "react-i18next"
import { useState } from "react"
import { Eye } from "lucide-react"
import { ProductDetailsModal } from "./productDetails.component"
import { getProductsPaginatedAPI, updateProductStatusAPI } from "@/feature/product/api/product.api"
import type { ProductListItem } from "@/feature/product/schema/product.schema"
import { usePermission } from "@/shared/auth/usePermission"
import { PaginatedAdminTable } from "@/shared/component/paginatedAdminTable.component"
import { EditLink } from "@/shared/component/editLink.component"
import { StatusBadge } from "@/shared/component/statusBadge.component"
import { StatusToggleButton } from "@/shared/component/statusToggleButton.component"
import { useStatusToggle } from "@/shared/hook/useStatusToggle"
import { formatDateTime } from "@/shared/format/date"
import { statusPillClassName } from "@/shared/utils/statusPillClassName"

import { DuplicateProductModal } from "./duplicateProductModal.component"
import { Button } from "@/shared/component/button.component"

export function ProductTable() {
    const { t, i18n } = useTranslation()
    const [duplicateId, setDuplicateId] = useState<number | null>(null)
    const [detailsId, setDetailsId] = useState<number | null>(null)
    const { hasPermission } = usePermission()
    const { isPending, toggle } = useStatusToggle({ mutationFn: updateProductStatusAPI, invalidateKey: "products" })

    return (
        <><PaginatedAdminTable<ProductListItem>
            queryKey={["products", "paginated"]}
            queryFn={getProductsPaginatedAPI}
            searchPlaceholder={t("product.table.searchPlaceholder")}
            emptyMessage={t("product.table.empty")}
            renderActions={(product) => (
                <div className="flex items-center gap-4">
                    {hasPermission("products:view") && <button type="button"
                        title={t("productDetails.view")} aria-label={t("productDetails.viewProduct", { name: product.displayName })}
                        className="flex size-10 shrink-0 items-center justify-center rounded-action text-ink-600 transition-colors hover:bg-customize-mint hover:text-brand-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                        onClick={() => setDetailsId(product.id)}><Eye size={19} aria-hidden="true" /></button>}
                    {hasPermission("products:create") && product.isActive && <Button variant="secondary" onClick={() => setDuplicateId(product.id)}>{t("duplication.action")}</Button>}
                    {!product.isActive && hasPermission("products:delete") && <PermanentDeleteButton name={product.displayName} onDelete={() => permanentlyDeleteProductAPI(product.id)} queryKeys={["products", "productVariants", "fixedProductDetails"]} />}
                    <EditLink to={`/admin/products/${product.id}/edit`} permission="products:edit" />
                    {hasPermission("products:edit") && (
                        <StatusToggleButton
                            isActive={product.isActive}
                            isPending={isPending}
                            onToggle={() => toggle(product.id, product.displayName, product.isActive)}
                        />
                    )}
                </div>
            )}
            columns={[
                { key: "id", header: t("common.id"), render: (product) => product.id },
                // Borrador = recorrido guiado sin terminar: no sale en los cotizadores.
                { key: "displayName", header: t("product.form.displayName"), render: (product) => <>{product.displayName}{product.setupStatus === "draft" && <span className={`ml-2 ${statusPillClassName("warning")}`}>{t("productSetup.draft")}</span>}</> },
                {
                    key: "sku", header: t("product.table.sku"),
                    render: (product) => product.productVariants.length > 0 ? (
                        <ul className="space-y-1">
                            {product.productVariants.map((variant) => (
                                <li key={variant.id} className="font-mono text-sm">{variant.skuCode}</li>
                            ))}
                        </ul>
                    ) : <span className="text-ink-600">{t("product.table.noSku")}</span>,
                },
                {
                    key: "status",
                    header: t("common.status"),
                    render: (product) => <StatusBadge isActive={product.isActive} />,
                },
                {
                    key: "updatedAt",
                    header: t("common.updatedAt"),
                    render: (product) => formatDateTime(product.updatedAt, i18n.language),
                },
            ]}
        />
        {duplicateId !== null && hasPermission("products:create") && <DuplicateProductModal productId={duplicateId} onClose={() => setDuplicateId(null)} />}
        {detailsId !== null && hasPermission("products:view") && <ProductDetailsModal productId={detailsId} onClose={() => setDetailsId(null)} />}</>
    )
}
