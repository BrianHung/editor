---
"@editor-components/autocomplete": minor
"@editor-components/emoji": minor
---

A `:` menu can be emoji-components' picker grid, as Notion's is. `setCompletionList(id, { ownKeys: true })` names a list that moves its own highlight and picks with its own keys on the editor's DOM: while it is open, the plugin leaves it ↑ ↓, Page Up and Down, Enter and Tab, keeps them from the editor's other bindings, and keeps Escape; `useEmojiMenu({ ownKeys: true })` passes it. `searchEmoji` and `emojiCompletions` take `matchBy: "shortcode" | "search"`, as emoji-components' suggestions do: by search, names and keywords through the store's search engine, waited for when it answers later. `defineEmoji({ lazy: true })` loads the data on the first `:` query rather than when the editor mounts, and `useEditorEmojiStore` leaves loading to the editor.
