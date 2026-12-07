import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useTranslation } from "react-i18next"
import { toast } from "sonner"
import { createSubCategorySchema } from "@/feature/category/schema/subCategory.schema"
import type { CreateSubCategoryInput, SubCategoryResponse } from "@/feature/category/schema/subCategory.schema"
import { createSubCategoryAPI } from "@/feature/category/api/subCategory.api"
import { Modal } from "@/shared/component/modal.component"
import { Button } from "@/shared/component/button.component"
import { RegisteredField } from "@/shared/component/registeredField.component"
import { showErrorToast } from "@/shared/i18n/showErrorToast"

type Props = { categoryId: number; initialDisplayName: string; onCreated: (created: SubCategoryResponse) => void; onClose: () => void }

export function CreateSubCategoryModal({ categoryId, initialDisplayName, onCreated, onClose }: Readonly<Props>) {
    const { t } = useTranslation()
    const queryClient = useQueryClient()
    const { register, handleSubmit, formState: { errors } } = useForm<CreateSubCategoryInput>({
        resolver: zodResolver(createSubCategorySchema), defaultValues: { categoryId, displayName: initialDisplayName },
    })
    const create = useMutation({ mutationFn: createSubCategoryAPI,
        onSuccess: response => {
            if (!response) return
            queryClient.invalidateQueries({ queryKey: ["subCategories"] })
            toast.success(response.message)
            onCreated(response.data)
        }, onError: showErrorToast,
    })
    return <Modal title={t("subCategory.quickCreate.title")} onClose={onClose}>
        <form onSubmit={event => { event.stopPropagation(); handleSubmit(values => create.mutate(values))(event) }} noValidate>
            <fieldset disabled={create.isPending}>
                <input type="hidden" {...register("categoryId", { valueAsNumber: true })} />
                <RegisteredField id="quick-subCategory-name" name="displayName" label={t("subCategory.form.displayName")} register={register} errors={errors} required />
                <RegisteredField id="quick-subCategory-description" name="fullDescription" label={t("subCategory.form.fullDescription")} register={register} errors={errors} multiline />
                <div className="flex flex-wrap gap-3">
                    <Button type="submit" disabled={create.isPending}>{t(create.isPending ? "common.saving" : "common.save")}</Button>
                    <Button type="button" variant="secondary" onClick={onClose}>{t("common.cancel")}</Button>
                </div>
            </fieldset>
        </form>
    </Modal>
}
