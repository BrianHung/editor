---
"@editor-components/emoji": minor
---

Breaking (API freeze, see `docs/api-freeze.md`): `supplyEmojiStore` and `configureEmojiCompletions` are gone. The React parts swap emoji-components' store and `useEmojiCompletions`' options into compartments `defineEmoji` holds, under `Editor.Root` and `Editor.Provider` alike; without React, the store and options are what `defineEmoji` and `defineEmojiCompletions` are given. `emojiStoreOf`, `searchEmoji` and its `SearchEmojiOptions`, and `useEditorEmojiStore` from `/react` are no longer exported. `EmojiCompletionsOptions.matchBy` is `"shortcode" | "search"`.
