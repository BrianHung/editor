---
"@editor-components/emoji": minor
---

First release. `:shortcode:` conversion, completions and a picker over emoji-components (a peer, `^1.0.0-alpha.4`). Emoji are plain Unicode text in the document. `emojiCompletions` and `searchEmoji` match by shortcode or by search; `defineEmoji({ lazy: true })` loads the data on the first `:`; `useEmojiMenu()` in `/react` gives the `:` list in the shape emoji-components' menus take, as a list or as its picker grid.

Breaking: removed `emojiShortcodeRule`; `defineEmoji()` adds the `:shortcode:` input rule.
