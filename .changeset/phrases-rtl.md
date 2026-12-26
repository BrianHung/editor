---
"@editor-components/core": minor
"@editor-components/react": minor
"@editor-components/extensions": minor
"@editor-components/autocomplete": minor
"@editor-components/block-handle": minor
"@editor-components/block-selection": minor
"@editor-components/code-block": minor
"@editor-components/columns": patch
"@editor-components/composer": minor
"@editor-components/embed": minor
"@editor-components/find": minor
"@editor-components/link-popover": minor
"@editor-components/math": minor
"@editor-components/media": minor
"@editor-components/mermaid": patch
"@editor-components/page": minor
"@editor-components/table": minor
"@editor-components/table-of-contents": minor
---

Breaking (see `docs/api-freeze.md`, "Phrases and direction"): every word the packages show or announce is a phrase, as in CodeMirror. Core's `phrases` facet takes a record of English to your words, `phrase(state, "$1 of $2", 3, 12)` says one in an extension, and `usePhrase()` in a React part. The `*Labels` contexts (`ModeLabels`, `BlockHandleLabels`, `CodeBlockLabels`, `ComposerLabels`, `FindLabels`, `LinkPopoverLabels`, `MathLabels`, `MediaLabels`, `PageHeaderLabels`, `TableControlsLabels`, `EmbedLabels`, `TableOfContentsLabels`), the toggle, to-do and table of contents `labels` options and autocomplete's `announce` option and announcement types are removed. `completionKeys.nextInRow`, `previousInRow`, `openSubmenu` and `closeSubmenu` are `completionKeys.left` and `right`.

The editor reads its direction from the DOM (`textDirection(view)`, `useTextDirection()`): in right-to-left text ← and → that leave an equation, a captioned block, a column or a table, or move through a completion grid and its submenus, and the composer's attachments, go the way the text runs. Code blocks stay left to right.
