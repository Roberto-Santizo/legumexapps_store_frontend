import { NavLink } from "react-router-dom"
import { useTranslation } from "react-i18next"
import { LINE_CAPACITIES_PATH, OPERATION_SETTINGS_PATH } from "@/feature/rawMaterialTransformation/constant/transformationOperation.constant"
import { buttonClassName } from "@/shared/utils/buttonClassName"

// En la propia vista de parámetros no se muestra el botón "Parámetros por producto" (ya se está ahí
// y confundía al usuario); en Tasa de cambio sí, para volver.
export function OperationSettingsNavigation({ showParameters = true }: Readonly<{ showParameters?: boolean }>) {
    const { t } = useTranslation()
    return <nav aria-label={t("transformationOperation.settingsTitle")} className="mb-6 flex flex-wrap gap-2">
        {showParameters && <NavLink to={OPERATION_SETTINGS_PATH} end className={({ isActive }) => buttonClassName(isActive ? "primary" : "secondary")}>{t("transformationOperation.productParameters")}</NavLink>}
        <NavLink to={LINE_CAPACITIES_PATH} className={({ isActive }) => buttonClassName(isActive ? "primary" : "secondary")}>{t("lineCapacity.title")}</NavLink>
        <NavLink to={`${OPERATION_SETTINGS_PATH}/exchange-rate`} className={({ isActive }) => buttonClassName(isActive ? "primary" : "secondary")}>{t("transformationOperation.rateTitle")}</NavLink>
    </nav>
}
