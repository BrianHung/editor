---
"@editor-components/collaboration": minor
---

`yjsUndo()` (from `/yjs`) is y-prosemirror's `yUndoPlugin` as the editor's undo and redo. It keeps its undo manager through a reconfigure: y-prosemirror destroyed it whenever the editor's plugin views were drawn again (a compartment filled, such as a connection turned on), and ⌘Z then did nothing.
