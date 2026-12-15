const test = require("node:test")
const assert = require("node:assert/strict")
const fs = require("node:fs")
const path = require("node:path")

// Con inputValue controlado, react-select oculta la opción elegida mientras quede texto de búsqueda.
// Al elegir (set-value), al salir del campo o al cerrar el menú el texto se limpia para que se vea lo elegido.
for (const file of ["configurationSourceSelect.component.tsx", "transformationSourceSelect.component.tsx"]) {
    test(`${file} shows the chosen source after selecting it`, () => {
        const source = fs.readFileSync(path.join(__dirname, "../src/feature/rawMaterialTransformation/component", file), "utf8")
        assert.match(source, /onInputChange=\{\(next, meta\) => setInput\(meta\.action === "input-change" \? next : ""\)\}/)
        assert.doesNotMatch(source, /if \(meta\.action === "input-change"\) setInput\(next\)/)
    })
}
