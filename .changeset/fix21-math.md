---
"@editor-components/math": minor
---

Breaking (API freeze): `openMath(pos, select?)` is `openMathAt(pos, { select }?)`, with `OpenMathOptions`. Reconfiguring `defineMath({ edit })` changes the edit mode: it is kept beside the plugin, not in its state.
