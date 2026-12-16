---
"@editor-components/emoji": minor
---

`EmojiCompletionsOptions` (and `useEmojiCompletions`) take `rank` and `keywords`: `rank: "shortest"` lists the shortest shortcode first, as a chat app does; a list of shortcodes puts those first, in its order; `"common"`, the default, keeps the search engine's order. `keywords` maps a shortcode to more words its emoji is found by. New types `EmojiRanking` and `EmojiKeywords`.
