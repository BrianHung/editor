---
"@editor-components/extensions": minor
"@editor-components/review": patch
"@editor-components/toolbar": minor
"@editor-components/mentions": minor
---

`moveBlocksOut(to)` deletes the selected blocks and carries them in a `blocksMovedOut` effect, heard with `onEffect` once the move is applied: a refused dispatch never reaches the host. It runs only in the `"edit"` mode and isn't an undo step, so a rejected suggestion or an undo can't leave the blocks in both places. `proposeEdit` lets an edit marked `allowDocChange` through, as the suggest mode does.

`Toolbar.Button` takes `enabled`, for a button whose enabled state isn't its command's dry run. `MentionView` takes `iconElement` and `labelElement`, an app's own icon and label in its slots (`MentionViewProps`).
