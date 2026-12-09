---
"@editor-components/extensions": minor
"@editor-components/react": patch
---

`defineInvisibleCharacters({ visible? })` (`@editor-components/extensions/invisible-characters`) shows spaces as ·, line breaks as ¬ and paragraph ends as ¶, as decorations that a transaction redraws only where it changed the document. `setInvisibleCharacters(visible)` and `toggleInvisibleCharacters()` show and hide them; `isInvisibleCharacters(state)` reads it. `content.css` draws them in `--editor-invisible-characters-color`.
