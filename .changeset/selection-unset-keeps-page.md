---
"@editor-components/react": patch
---

With `--editor-selection-background` unset, selected text in the editor has the page's own highlight, or the browser's, again, not a transparent one: content.css's `::selection` rule is behind `@container editor-content not style(--editor-selection-background: initial)`, a query on the editor, which is named `editor-content`. Set, the token colors the editor's selected text alone, including text already drawn before it was set.
