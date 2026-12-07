---
"@editor-components/core": minor
"@editor-components/react": minor
"@editor-components/review": minor
"@editor-components/extensions": patch
"@editor-components/toolbar": patch
"@editor-components/link-popover": patch
"@editor-components/test-utils": patch
---

Modes: `defineMode("edit" | "suggest" | "comment" | "view")` in core, switched with `setMode` and `Editor.Root`'s `mode` prop (which replaces `editable`). One `filterTransaction` keeps the document unchanged in comment and view while another peer's edits still arrive; the text is `aria-readonly` with a mode description. `defineSuggestions()` in review records edits in the suggest mode as suggestions, on prosemirror-suggest-changes, with accept and reject. Core adds `facets.dispatchFilters` (`filterDispatch`) and `facets.blockMarks`; links open on click where the text can't be edited, and toolbar buttons that would edit are disabled there.
