---
"@editor-components/block-selection": minor
---

Typing a character over blocks selected as blocks does nothing, as in Notion, so a stray key after Escape can't erase the block. Delete and Backspace still delete them, and Enter goes back to the text. `defineBlockSelection({ typingReplaces: true })` keeps the old behaviour, where the key replaced the blocks.
