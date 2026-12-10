---
"@editor-components/extensions": minor
"@editor-components/react": patch
---

`defineInvisibleCharacters({ visible? })` (`@editor-components/extensions/invisible-characters`) shows spaces as ·, line breaks as ¬ and paragraph ends as ¶, as decorations. A long document is drawn only on screen and a screen either side, following scrolls, so 100,000 words cost what a few screens do; a transaction maps them and redraws only the text blocks it wrote (none for marks or attributes, and one for another peer's keystroke that y-prosemirror brings in as the whole document replaced). `setInvisibleCharacters(visible)` and `toggleInvisibleCharacters()` show and hide them; `isInvisibleCharacters(state)` reads it. `content.css` draws them in `--editor-invisible-characters-color`.
