---
"@editor-components/core": minor
"@editor-components/extensions": patch
---

`defineInputRule` binds prosemirror-inputrules' `undoInputRule` to Backspace (a `deleteBackward` handler at high priority) once, however many extensions add rules: Backspace right after any rule fired takes it back, with or without an undo history. `defineHistory` and `defineTypography` no longer bind it each, which bound it twice. `NamedCommand.handler` returns `Extension<never, never>`, as the facet input it is.
