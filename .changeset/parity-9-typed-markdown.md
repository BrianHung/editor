---
"@editor-components/extensions": patch
---

`**bold**`-style shortcuts and typed web addresses work when the text arrives in one go (an autocorrected word, an IME commit). They counted back from the last typed character, so a longer input made a mark step with its ends reversed, which corrupted the undo history ("NodeType.create can't construct text nodes" on a later undo).
