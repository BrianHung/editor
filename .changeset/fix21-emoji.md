---
"@editor-components/emoji": minor
---

`UseEmojiMenu` is declared here (with `EmojiMenuAnchor`), in the shape of emoji-components' suggestions value rather than extending it. Its prop getters merge with react-aria's `mergeProps`, so an app's object ref is set; option ids are autocomplete's `completionOptionId`. `react-aria` is an optional peer.
