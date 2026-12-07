---
"@editor-components/react": minor
"@editor-components/emoji": minor
"@editor-components/autocomplete": minor
---

`Editor.Provider` gives the hooks and parts a view you own (a composer's), so `useAutocomplete` and the `Autocomplete` parts serve any source, `@`, `/` or `:`, outside `Editor.Root`. `useEmojiMenu()` from `@editor-components/emoji/react` gives the `:` list in the shape emoji-components' suggestion menus take, and `EmojiMatch` carries the shortcode's `match` range and the store's `record`.
