import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useTranslation } from "react-i18next"
import { toast } from "sonner"
import { Button } from "./button.component"
import { useConfirm } from "../hook/useConfirm"
import { showErrorToast } from "../i18n/showErrorToast"

type Props = { name: string; onDelete: () => Promise<{ message: string }>; queryKeys: string[]; onDeleted?: () => void }

export function PermanentDeleteButton({ name, onDelete, queryKeys, onDeleted }: Readonly<Props>) {
    const { t } = useTranslation()
    const confirm = useConfirm()
    const client = useQueryClient()
    const mutation = useMutation({ mutationFn: onDelete, onSuccess: result => {
        queryKeys.forEach(key => { void client.invalidateQueries({ queryKey: [key] }) })
        toast.success(result.message)
        onDeleted?.()
    }, onError: showErrorToast })
    return <div className="min-w-0 space-y-2">
        <Button variant="danger" disabled={mutation.isPending} onClick={async () => {
            if (await confirm({ title: t("permanentDelete.title"), message: t("permanentDelete.message", { name }), confirmLabel: t("permanentDelete.title"), tone: "danger" })) mutation.mutate()
        }}>{t(mutation.isPending ? "common.loading" : "permanentDelete.title")}</Button>
        {mutation.isError && <p role="alert" className="max-w-sm whitespace-normal break-words text-sm text-danger">{mutation.error.message}</p>}
    </div>
}
