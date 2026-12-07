import { useConfirm } from "@/shared/hook/useConfirm"
import { showErrorToast } from "@/shared/i18n/showErrorToast"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useTranslation } from "react-i18next"
import { toast } from "sonner"

type StatusToggleOptions = {
    mutationFn: (id: number, isActive: boolean) => Promise<{ message: string }>
    invalidateKey: string
}

export function useStatusToggle({ mutationFn, invalidateKey }: StatusToggleOptions) {
    const { t } = useTranslation()
    const confirm = useConfirm()
    const queryClient = useQueryClient()

    const mutation = useMutation({
        mutationFn: ({ id, isActive }: { id: number; isActive: boolean }) => mutationFn(id, isActive),
        onSuccess: (data) => {
            queryClient.invalidateQueries({ queryKey: [invalidateKey] })
            toast.success(data.message)
        },
        onError: (error) => {
            showErrorToast(error)
        },
    })

    async function toggle(id: number, displayName: string, isActive: boolean) {
        if (isActive && !await confirm({ title: t("common.deactivate"), message: t("common.confirmDeactivate", { name: displayName }), confirmLabel: t("common.deactivate"), tone: "danger" })) return
        mutation.mutate({ id, isActive: !isActive })
    }

    return { isPending: mutation.isPending, toggle }
}
