---
"@editor-components/emoji": minor
---

First release. `:shortcode:` conversion, completions and a picker over emoji-components (a peer, `^1.0.0-alpha.4`). Emoji are plain Unicode text in the document. `emojiCompletions` and `searchEmoji` match by shortcode or by search; `defineEmoji({ lazy: true })` loads the data on the first `:`; `useEmojiCompletions(options)` supplies emoji-components' store as it mounts, so the `:` list opens from the first `:xx` with no code of the host's, and sets its options live (`configureEmojiCompletions`, over `emojiCompletions`' own), under `Editor.Root` (where it adds the source) and `Editor.Provider` (where the view's state has it) alike; `useEmojiMenu()` in `/react` gives the `:` list in the shape emoji-components' menus take, as a list or as its picker grid.

Breaking: removed `emojiShortcodeRule`; `defineEmoji()` adds the `:shortcode:` input rule.
