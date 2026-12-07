import type { LineCapacityFormValues } from "@/feature/rawMaterialTransformation/schema/transformationOperation.schema"

export function defaultInputState(stage: LineCapacityFormValues["stage"]): LineCapacityFormValues["inputState"] {
    return stage === "reception" || stage === "washing" ? "raw_material" : "frozen"
}
