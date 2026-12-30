import z from "zod"
import { OPERATION_STAGES } from "@/feature/rawMaterialTransformation/schema/transformationOperation.schema"

const count = z.number().int().nonnegative()

// Un producto del Excel de Transformaciones que se crea o cambia: su ruta (líneas por etapa) y el costo por libra que
// queda en el catálogo de materias primas.
const itemSchema = z.object({
    row: z.number().int(),
    outputCode: z.string(),
    outputName: z.string(),
    sourceCode: z.string(),
    stages: z.array(z.object({ stage: z.enum(OPERATION_STAGES), templateCode: z.string() })),
    // null: el producto es nuevo en el catálogo.
    before: z.number().nullable(),
    after: z.number(),
    percent: z.number().nullable(),
    warning: z.boolean(),
    newRoute: z.boolean(),
    routeChanged: z.boolean(),
    previousSourceCode: z.string().nullable(),
    linked: z.boolean(),
    replacedRoutes: count,
    legacyLabor: z.boolean(),
    renamed: z.boolean(),
})

// Vista previa (POST /raw-material-transformations/bulk/preview): sin hash mientras haya errores.
export const transformationImportPreviewSchema = z.object({
    previewHash: z.string().regex(/^[a-f0-9]{64}$/).nullable(),
    summary: z.object({ rows: count, created: count, updated: count, unchanged: count, skipped: count, newRoutes: count, linked: count, replacedRoutes: count, warnings: count }),
    created: z.array(itemSchema),
    updated: z.array(itemSchema),
    // Transformaciones anteriores sin ruta cuya fila no trae líneas: no se tocan.
    skipped: z.array(z.object({ row: z.number().int(), outputCode: z.string(), outputName: z.string() })),
    issues: z.array(z.object({ row: z.number().int(), field: z.string(), message: z.string() })),
})
export const transformationImportResultSchema = z.object({ created: count, updated: count, unchanged: count, skipped: count })

export type TransformationImportPreview = z.infer<typeof transformationImportPreviewSchema>
export type TransformationImportItem = TransformationImportPreview["created"][number]
