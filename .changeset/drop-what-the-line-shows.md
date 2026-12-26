---
"@editor-components/extensions": minor
"@editor-components/block-handle": patch
---

A dragged block lands where its drop line is. `blockDrop(doc, pos, slice)` from `@editor-components/extensions/drop-indicator` replaces `dropsAt`: it gives what whole blocks dropped at `pos` put there, the slice as dragged or closed through the parents it was dragged out of, or null. The drop line is drawn only where it gives a slice, and the drop inserts that slice at the line's position, removes the blocks from where they were, and selects them, as one change to undo. A numbered item dropped above a bulleted list stays numbered, as its own list; dropped between bullets, it becomes one. The block handle drags its blocks open through their parents, so the list an item came from goes with it. Text and file drops are unchanged.
