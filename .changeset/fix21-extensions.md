---
"@editor-components/extensions": minor
---

Breaking (API freeze, see `docs/api-freeze.md`): `toggleFold(pos)` is `toggleFoldAt(pos)`, the named command `toggleFoldAtCursor` is `toggleFold`, `selectBlock(pos)` is `selectBlockAt(pos)`, and `setBlockWidth(width, pos?)` acts on the selected block by default. `/toggle-heading` and `/flat-list` re-export `isFolded`, `toggleFold`, `toggleFoldAt` and `ToggleLabels`; `/clipboard` exports `PlainText`; `TextAlignOptions.types` is readonly. Fixes: an edit that carries the cursor into a folded body unfolds it; Enter in the middle of a folded summary keeps the body folded under the first half; a table is a block to the block actions; HTML from other ProseMirror apps goes through the paste cleaners (this editor marks its own copies with `data-copied-from`); a flat toggle copied into a nested-list editor pastes as a toggle list; Backspace at the start of a toggle heading lifts its content, so positions inside map through.
