import type { OperationConfiguration } from "@/feature/rawMaterialTransformation/schema/transformationOperation.schema"
import { OPERATION_STAGES, stageLineKey } from "@/feature/rawMaterialTransformation/schema/transformationOperation.schema"

type OperationStage = (typeof OPERATION_STAGES)[number]
type StageRow = { stage: OperationStage; templateId: number }

// Ruta del producto (una por producto, 2026-12-29): la del costo guardado si sigue activa; si no, la más reciente
// (el servidor las devuelve de la más nueva a la más vieja).
export function productRoute(configurations: OperationConfiguration[], preferredId?: number): OperationConfiguration | null {
    return configurations.find(row => row.id === preferredId) ?? configurations[0] ?? null
}

// Lo que el formulario guarda de la ruta existente para actualizarla (y no crear otra).
export function routeReference(route: OperationConfiguration) {
    return { id: route.id, revision: route.revision, displayName: route.displayName, targetName: route.targetName, sourceCode: route.sourceCode }
}

// Etapas en el orden en que se calculan: orden de etapa, y dos líneas de la misma etapa conservan su orden.
export function routeStagesOf(route: { stages: StageRow[] }): StageRow[] {
    return OPERATION_STAGES.flatMap(stage => route.stages.filter(row => row.stage === stage).map(row => ({ stage: row.stage, templateId: row.templateId })))
}

// Posición de una etapa nueva: después de la última fila de su misma etapa o de las anteriores.
export function stageInsertIndex(rows: { stage: OperationStage }[], stage: OperationStage): number {
    const order = OPERATION_STAGES.indexOf(stage)
    return rows.reduce((index, row, position) => OPERATION_STAGES.indexOf(row.stage) <= order ? position + 1 : index, 0)
}

export function sameStages(a: StageRow[], b: StageRow[]): boolean {
    return a.length === b.length && a.every((row, index) => stageLineKey(row) === stageLineKey(b[index]))
}
