---
"@editor-components/emoji": minor
---

First release. `:shortcode:` conversion, completions and a picker over emoji-components (a peer, `^1.0.0-alpha.4`). Emoji are plain Unicode text in the document. `defineEmojiCompletions` and `searchEmoji` match by shortcode or by search; `defineEmoji({ lazy: true })` loads the data on the first `:`; `useEmojiCompletions(options)` supplies emoji-components' store as it mounts, so the `:` list opens from the first `:xx` with no code of the host's, and sets its options live (`configureEmojiCompletions`, over `emojiCompletions`' own), under `Editor.Root` (where it adds the source) and `Editor.Provider` (where the view's state has it) alike; `useEmojiMenu()` in `/react` gives the `:` list in the shape emoji-components' menus take, as a list or as its picker grid.

Breaking: removed `emojiShortcodeRule`; `defineEmoji()` adds the `:shortcode:` input rule.

Breaking: `emojiCompletions(options)` is now `defineEmojiCompletions(options)`, an extension that adds the `:` source to autocomplete: write `union(defineEmoji(), defineEmojiCompletions())` where you wrote `defineAutocomplete({ sources: [emojiCompletions()] })`. `useEmojiCompletions` knows one is there from a facet, not a registry of sources.

`defineEmoji`'s store and `lazy` are a static facet; the plugin state holds only what changes while the editor runs, read in order. The `:shortcode:` rule only returns its transaction, which carries the emoji it put in; a transaction listener counts the use.

Two `defineEmoji` merge field by field, as CodeMirror's `combineConfig` does: each of `store` and `lazy` comes from the highest that sets it.
