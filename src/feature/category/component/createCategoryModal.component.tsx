import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useTranslation } from "react-i18next"
import { toast } from "sonner"
import { createCategorySchema } from "@/feature/category/schema/category.schema"
import type { CreateCategoryInput, CategoryResponse } from "@/feature/category/schema/category.schema"
import { createCategoryAPI } from "@/feature/category/api/category.api"
import { Modal } from "@/shared/component/modal.component"
import { Button } from "@/shared/component/button.component"
import { RegisteredField } from "@/shared/component/registeredField.component"
import { showErrorToast } from "@/shared/i18n/showErrorToast"

type Props = { initialDisplayName: string; onCreated: (created: CategoryResponse) => void; onClose: () => void }

export function CreateCategoryModal({ initialDisplayName, onCreated, onClose }: Readonly<Props>) {
    const { t } = useTranslation()
    const queryClient = useQueryClient()
    const { register, handleSubmit, formState: { errors } } = useForm<CreateCategoryInput>({
        resolver: zodResolver(createCategorySchema), defaultValues: { displayName: initialDisplayName },
    })
    const create = useMutation({ mutationFn: createCategoryAPI,
        onSuccess: response => {
            if (!response) return
            queryClient.invalidateQueries({ queryKey: ["categories"] })
            toast.success(response.message)
            onCreated(response.data)
        }, onError: showErrorToast,
    })
    return <Modal title={t("category.quickCreate.title")} onClose={onClose}>
        <form onSubmit={event => { event.stopPropagation(); handleSubmit(values => create.mutate(values))(event) }} noValidate>
            <fieldset disabled={create.isPending}>
                <RegisteredField id="quick-category-name" name="displayName" label={t("category.form.displayName")} register={register} errors={errors} required />
                <RegisteredField id="quick-category-description" name="fullDescription" label={t("category.form.fullDescription")} register={register} errors={errors} multiline />
                <div className="flex flex-wrap gap-3">
                    <Button type="submit" disabled={create.isPending}>{t(create.isPending ? "common.saving" : "common.save")}</Button>
                    <Button type="button" variant="secondary" onClick={onClose}>{t("common.cancel")}</Button>
                </div>
            </fieldset>
        </form>
    </Modal>
}
