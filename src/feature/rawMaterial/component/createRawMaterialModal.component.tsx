import { showErrorToast } from "@/shared/i18n/showErrorToast"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useTranslation } from "react-i18next"
import { toast } from "sonner"
import { createRawMaterialSchema } from "@/feature/rawMaterial/schema/rawMaterial.schema"
import type { CreateRawMaterialInput, RawMaterialResponse } from "@/feature/rawMaterial/schema/rawMaterial.schema"
import { createRawMaterialAPI } from "@/feature/rawMaterial/api/rawMaterial.api"
import { RawMaterialForm } from "@/feature/rawMaterial/component/rawMaterialForm.component"
import { Modal } from "@/shared/component/modal.component"
import { Button } from "@/shared/component/button.component"

type CreateRawMaterialModalProps = {
    initialDisplayName: string
    onCreated: (rawMaterial: RawMaterialResponse) => void
    onClose: () => void
}

// Alta rápida desde RawMaterialSelect: reusa RawMaterialForm, con la misma validación que la página
// de creación (costPerUnit es obligatorio: sin él la materia prima costaría $0 sin aviso).
export function CreateRawMaterialModal({ initialDisplayName, onCreated, onClose }: Readonly<CreateRawMaterialModalProps>) {
    const { t } = useTranslation()
    const queryClient = useQueryClient()

    const {
        register,
        handleSubmit,
        watch,
        setValue,
        formState: { errors },
    } = useForm<CreateRawMaterialInput>({
        resolver: zodResolver(createRawMaterialSchema),
        defaultValues: { displayName: initialDisplayName, origin: "plant" },
    })

    const createMutation = useMutation({
        mutationFn: createRawMaterialAPI,
        onSuccess: (data) => {
            queryClient.invalidateQueries({ queryKey: ["rawMaterials"] })
            toast.success(data.message)
            onCreated(data.data)
        },
        onError: (error) => showErrorToast(error),
    })

    const onSubmit = handleSubmit((formData) => {
        createMutation.mutate(formData)
    })

    return (
        <Modal title={t("rawMaterial.create.title")} onClose={onClose}>
            <form onSubmit={onSubmit}>
                <RawMaterialForm register={register} errors={errors} watch={watch} setValue={setValue} />
                <div className="flex gap-3">
                    <Button type="submit" disabled={createMutation.isPending}>
                        {createMutation.isPending ? t("common.saving") : t("common.save")}
                    </Button>
                    <Button type="button" variant="secondary" onClick={onClose}>
                        {t("common.cancel")}
                    </Button>
                </div>
            </form>
        </Modal>
    )
}
