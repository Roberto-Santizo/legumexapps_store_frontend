const test = require("node:test")
const assert = require("node:assert/strict")
const fs = require("node:fs")
const path = require("node:path")

test("new line capacity picks its line with a searchable select", () => {
    const source = fs.readFileSync(path.join(__dirname, "../src/feature/rawMaterialTransformation/page/editLineCapacity.page.tsx"), "utf8")
    assert.match(source, /<SearchableSelect inputId="capacity-template"/)
    assert.doesNotMatch(source, /<Select id="capacity-template"/)
    // Busca por cualquier parte de la etiqueta: el código de línea (1LNDTA) va dentro del código de plantilla (MOD-1LNDTA).
    assert.match(source, /searchText: label/)
    assert.match(source, /includes\(input\.trim\(\)\.toLowerCase\(\)\)/)
})
