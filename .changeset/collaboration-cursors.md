---
"@editor-components/collaboration": minor
"@editor-components/react": minor
---

New package, `@editor-components/collaboration`: other people's cursors and selections, each with a name and a color, and who is in the document. `defineCollaborationCursors` draws people at positions you give it (`setCollaborators`, read back with `collaborators(state)` or `useCollaborators()`); `/yjs`, `/loro` and `/automerge` adapt y-prosemirror's cursor plugin, loro-prosemirror's cursor plugin and automerge-repo's `Presence`. A name fades a few seconds after its person stops moving or typing, and shows on hover. The styles are in `@editor-components/react`'s `content.css`, with `--editor-collab-*` tokens.
