---
"@editor-components/core": minor
"@editor-components/review": patch
"@editor-components/react": patch
"@editor-components/emoji": patch
"@editor-components/code-block": patch
---

One transaction path. `Facet.combineConfig` keeps every option every input sets, throws a
`RangeError` naming an option two inputs set differently with no merge for it, and fills only what's
missing from the defaults, as CodeMirror's does. `correctTransaction` is the one rewrite: a view
dispatches what it returns, and the mode's guard refuses a suggest-mode edit given to `state.apply`
as typed, so a bare state ends where a view does, undo and redo included. Corrections are appended
in `state.apply` alone, so a listener hears the edit and then its correction. The suggest mode's
record and `useDeferredContent` derive from the real state rather than building one. `code-block.ts`
is split into its node, commands, view and Markdown, with the same API.
