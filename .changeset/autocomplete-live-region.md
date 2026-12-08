---
"@editor-components/autocomplete": patch
---

The text stays a textbox while a list is open: it has `aria-autocomplete="list"`, `aria-controls` and `aria-activedescendant` only while a named listbox is on screen, and no longer `aria-expanded` or `aria-haspopup`, which a textbox doesn't allow. Each editor has a live region of its own, on the page from the start, that says "12 results" or "No results" as a list opens or its count changes, and "Heading 2, 3 of 12" once the highlight rests; `defineAutocomplete({ announce })` words it differently, or `announce: false` says nothing. `Autocomplete.Status` is no longer a live region, so the count isn't said twice.
