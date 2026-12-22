---
"@editor-components/core": minor
"@editor-components/extensions": patch
"@editor-components/code-block": patch
"@editor-components/mentions": patch
"@editor-components/review": patch
"@editor-components/page": patch
"@editor-components/table": patch
"@editor-components/comments": patch
"@editor-components/collaboration": patch
---

A feature added twice is taken once: `union(basicSetup(), color())` no longer throws, as CodeMirror's `history()` added twice. Facets gain `facet.from(pluginKey, get)`, an input that follows a plugin's state; `requestMeasure` batches layout reads before writes; `correction` keeps an invariant inside the edit that would break it.
