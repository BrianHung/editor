---
"@editor-components/core": minor
"@editor-components/review": minor
"@editor-components/collaboration": minor
---

Block suggestions reach every peer. y-prosemirror and loro-prosemirror don't write marks on nodes, so `defineYjsSync` and `defineLoroSync` write each node's marks to an attribute as well and put them back from it (`nodeMarksAsAttrs` and `withNodeMarks` in `@editor-components/core/binding`). Automerge keeps no marks on blocks: `defineAutomergeSync` says so through core's new `keepsBlockMarks`, and the suggest mode refuses an edit it would record as one. `defineAutomergeSync` checks each peer's change it draws against the replica, as @automerge/prosemirror draws changes that arrive together wrong; `defineYjsSync` draws a change again where y-prosemirror threw restoring a node selection; and what a plugin appends to a change kept out of the history is kept out of a binding's undo manager too.
