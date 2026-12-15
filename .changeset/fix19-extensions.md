---
"@editor-components/extensions": minor
---

⌘Enter is a named command in to-dos (`toggleChecked`, now a `NamedCommand`) and in toggles (`toggleFoldAtCursor`, new), so a host moves either with `.bind(keys)`, and `aria-keyshortcuts` says the keys bound. A fold survives moving a block past its toggle and Shift-Tab, and Backspace or Delete beside a folded toggle joins its summary rather than its hidden body. `[X] ` makes a ticked to-do, an autolinked address keeps a `)` it opened, a monospace table cell stays in its table, a Notion clipboard listing a block many times writes it once, and a task item's indented paragraphs stream as parse reads them.
