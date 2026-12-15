---
"@editor-components/autocomplete": patch
---

Picking an option whose `apply` is a function (emoji, mentions) leaves the list closed: its edit no longer reads as typing. `Autocomplete.Label` takes `render` when the query matched part of it, and has `data-slot="autocomplete-label"`; `Group`'s `labelProps.render` draws the heading instead of landing on the DOM. `useCompletionList` names its list through `useCommandEffect`.
