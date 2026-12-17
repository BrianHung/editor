---
"@editor-components/block-selection": patch
---

Shift-↑ from a block above the origin keeps that block's own level, so it takes in a list's nested line rather than the whole item. A selected block's tint can reach past it with `--editor-block-selection-outset` and `--editor-block-selection-clip`.
