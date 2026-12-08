---
"@editor-components/autocomplete": patch
"@editor-components/emoji": patch
---

Announcements name the list: "Blocks, 12 results" and "Blocks, no results", from the listbox's `aria-label`, which `Autocomplete.List` now registers with the text itself (`useCompletionList({ id, label })`, `setCompletionList(id, { label })`). A custom `announce.count(count, list)` and `option(option, index, count, list)` are given the list's `label` and `state`. `useEmojiMenu`'s list is named by its suggestions label.
