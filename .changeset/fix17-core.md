---
"@editor-components/core": patch
---

Transaction listeners hear a fresh state given to the view (`updateState(createState(…))`, Root's HTML hydration) as one update with `gap: true`, as documented, instead of nothing. `sequence` and `rebaseTransaction` keep all of a transaction's meta, so a command's `closeHistory` starts its own undo step through `sequence`. `defineKeymap({ "Mod-b": null })` also unbinds the platform's name for the key (`Ctrl-b` off a Mac, `Meta-b` on one). `setContent` sets the new document's own attributes. `insertNode` selects a block atom it inserts in the middle of a paragraph. `isInCode($pos)`: whether a position is in a code textblock.
