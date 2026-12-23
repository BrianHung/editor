---
"@editor-components/core": minor
"@editor-components/review": patch
"@editor-components/collaboration": patch
"@editor-components/extensions": patch
"@editor-components/react": patch
---

Nothing is view-only: `dispatchFilter` is removed, and the suggest mode's record and the Automerge
binding's peer change run in `state.apply` as in a view. `filterDispatch` is now `correctTransaction`
(it never drops a transaction). `Facet.combineConfig<Config>` is typed by the facet's output, as
CodeMirror's is, and `Facet.CombinedConfig` is removed.
