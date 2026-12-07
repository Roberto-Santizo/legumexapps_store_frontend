import { useQuery } from "@tanstack/react-query"
import { useState } from "react"
import { getClientsAPI } from "@/feature/client/api/client.api"
import { CatalogCreatableSelect } from "@/shared/component/catalogCreatableSelect.component"
import { CreateClientModal } from "@/feature/client/component/createClientModal.component"
import type { ClientResponse } from "@/feature/client/schema/client.schema"
import type { SearchableSelectOption } from "@/shared/component/searchableSelect.component"

type ClientSelectProps = {
    inputId?: string
    hasError?: boolean
    value: number | undefined
    onChange: (value: number | undefined) => void
}

export function ClientSelect({ inputId, hasError, value, onChange }: Readonly<ClientSelectProps>) {
    const [createdClient, setCreatedClient] = useState<ClientResponse | null>(null)
    const clientsQuery = useQuery({ queryKey: ["clients"], queryFn: getClientsAPI })

    const rows = clientsQuery.data?.data ?? []
    const options: SearchableSelectOption[] = (createdClient && !rows.some(row => row.id === createdClient.id) ? [...rows, createdClient] : rows)
        .filter((client) => client.isActive)
        .map((client) => ({
            value: client.id,
            label: client.name,
        }))

    return (
        <CatalogCreatableSelect
            inputId={inputId}
            hasError={hasError}
            options={options}
            value={value}
            onChange={onChange}
            isDisabled={clientsQuery.isLoading || clientsQuery.isError}
            renderCreateModal={props => <CreateClientModal {...props} onCreated={created => { setCreatedClient(created); props.onCreated(created) }} />}
        />
    )
}
