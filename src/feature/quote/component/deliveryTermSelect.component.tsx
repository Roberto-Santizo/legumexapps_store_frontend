import { useTranslation } from "react-i18next"
import { DELIVERY_TERMS, type DeliveryTerm } from "@/feature/product/constant/deliveryTerm.constant"
import { FormField } from "@/shared/component/formField.component"
import { Select } from "@/shared/component/select.component"

export function DeliveryTermSelect({ value, onChange }: Readonly<{ value: DeliveryTerm; onChange: (value: DeliveryTerm) => void }>) {
    const { t } = useTranslation()
    return <FormField label={t("quote.deliveryTerm.label")} htmlFor="deliveryTerm">
        <Select id="deliveryTerm" value={value} onChange={event => onChange(event.target.value as DeliveryTerm)}>
            {DELIVERY_TERMS.map(term => <option key={term} value={term}>{t(`quote.deliveryTerm.options.${term}`)}</option>)}
        </Select>
        <p className="mt-2 text-sm text-ink-600">{t("quote.deliveryTerm.hint")}</p>
    </FormField>
}
