---
"@editor-components/autocomplete": minor
---

Submenus: a completion with a `submenu` shows its options in the list's place when it is picked (Enter, Tab or a click), named by its label, as ChatGPT's `/` Model does; picking one of them applies over the query. The option has `aria-haspopup="listbox"`, and the text's `aria-activedescendant` follows into the submenu (`completionOptionId` names each option, after the `path` of open submenus). Escape closes the whole list; `defineAutocomplete({ submenuKeys: true })` gives a menu's keys instead: → opens the highlighted option's submenu, ← and Escape go back. `openCompletionSubmenu(index?)` and `closeCompletionSubmenu()` do the same as commands, and `autocompleteOf` and `useAutocomplete` give the submenu's `parent` and `path`.
