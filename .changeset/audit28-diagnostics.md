---
"@editor-components/core": minor
"@editor-components/autocomplete": patch
"@editor-components/block-handle": patch
"@editor-components/block-selection": patch
"@editor-components/code-block": patch
"@editor-components/code-highlights": patch
"@editor-components/collaboration": patch
"@editor-components/columns": patch
"@editor-components/comments": patch
"@editor-components/composer": patch
"@editor-components/embed": patch
"@editor-components/extensions": patch
"@editor-components/find": patch
"@editor-components/link-popover": patch
"@editor-components/markdown": patch
"@editor-components/math": patch
"@editor-components/media": patch
"@editor-components/mentions": patch
"@editor-components/message": patch
"@editor-components/page": patch
"@editor-components/react": patch
"@editor-components/table": patch
"@editor-components/table-of-contents": patch
"@editor-components/toolbar": patch
---

Every error the packages throw and every warning they log has a code, `<package>/<what>`: an error is the same `Error`, `RangeError` or `TypeError` as before with a `code`, and a warning ends with `[code]`. Core adds `editorError`, `isEditorError` and `logWarning` (with `DiagnosticCode`, `EditorDiagnostic`, `EditorError`, `EditorErrorOptions`) for an extension's own; `isEditorError(error, "core/cant-swap")` catches by code. Every code is listed in `docs/api-conventions.md`.
