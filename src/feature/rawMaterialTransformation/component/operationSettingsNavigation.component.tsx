import { NavLink } from "react-router-dom"
import { useTranslation } from "react-i18next"
import { EXCHANGE_RATE_PATH, LINE_CAPACITIES_PATH } from "@/feature/rawMaterialTransformation/constant/transformationOperation.constant"
import { usePermission } from "@/shared/auth/usePermission"
import { buttonClassName } from "@/shared/utils/buttonClassName"

const tabClassName = ({ isActive }: { isActive: boolean }) => buttonClassName(isActive ? "primary" : "secondary")

// Datos que usan las rutas de Transformación de MP: rendimientos por línea y tipo de cambio compartido.
export function OperationSettingsNavigation() {
    const { t } = useTranslation()
    const { hasPermission } = usePermission()
    return <nav aria-label={t("nav.groups.production")} className="mb-6 flex flex-wrap gap-2">
        {hasPermission("rawMaterialTransformations:view") && <NavLink to="/admin/raw-material-transformations" end className={tabClassName}>{t("rawMaterialTransformation.navTitle")}</NavLink>}
        <NavLink to={LINE_CAPACITIES_PATH} className={tabClassName}>{t("lineCapacity.title")}</NavLink>
        <NavLink to={EXCHANGE_RATE_PATH} className={tabClassName}>{t("transformationOperation.rateTitle")}</NavLink>
    </nav>
}
