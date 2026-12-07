import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useTranslation } from "react-i18next"
import { toast } from "sonner"
import { createClientSchema } from "@/feature/client/schema/client.schema"
import type { CreateClientInput, ClientResponse } from "@/feature/client/schema/client.schema"
import { createClientAPI } from "@/feature/client/api/client.api"
import { Modal } from "@/shared/component/modal.component"
import { Button } from "@/shared/component/button.component"
import { RegisteredField } from "@/shared/component/registeredField.component"
import { showErrorToast } from "@/shared/i18n/showErrorToast"

type Props = { initialDisplayName: string; onCreated: (created: ClientResponse) => void; onClose: () => void }

export function CreateClientModal({ initialDisplayName, onCreated, onClose }: Readonly<Props>) {
    const { t } = useTranslation()
    const queryClient = useQueryClient()
    const { register, handleSubmit, formState: { errors } } = useForm<CreateClientInput>({
        resolver: zodResolver(createClientSchema), defaultValues: { name: initialDisplayName },
    })
    const create = useMutation({ mutationFn: createClientAPI,
        onSuccess: response => {
            if (!response) return
            queryClient.invalidateQueries({ queryKey: ["clients"] })
            toast.success(response.message)
            onCreated(response.data)
        }, onError: showErrorToast,
    })
    return <Modal title={t("client.quickCreate.title")} onClose={onClose}>
        <form onSubmit={event => { event.stopPropagation(); handleSubmit(values => create.mutate(values))(event) }} noValidate>
            <fieldset disabled={create.isPending}>
                <RegisteredField id="quick-client-name" name="name" label={t("client.form.name")} register={register} errors={errors} required />
                <div className="flex flex-wrap gap-3">
                    <Button type="submit" disabled={create.isPending}>{t(create.isPending ? "common.saving" : "common.save")}</Button>
                    <Button type="button" variant="secondary" onClick={onClose}>{t("common.cancel")}</Button>
                </div>
            </fieldset>
        </form>
    </Modal>
}
