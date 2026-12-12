---
"@editor-components/collaboration": minor
---

First release. Other people's cursors, selections and names, and who is in the document, drawn as decorations only. `defineCollaborationCursors` takes positions you give (`setCollaborators`, `collaboratorsOf`, `useCollaborators()` in `/react`); `/yjs`, `/loro` and `/automerge` adapt y-prosemirror, loro-prosemirror and automerge-repo's `Presence`. Styles are in `@editor-components/react`'s `content.css`, with `--editor-collab-*` tokens.

Breaking: removed `createCaret` and `selectionAttrs`; the `/yjs`, `/loro` and `/automerge` adapters draw carets and selections.

A caret drawn only reads whether its person is idle; their timer starts where the adapter hears of them, and an idle mark goes to the carets drawn for them rather than a search of the editor.

The Automerge adapter reads the text once per update of who is here, not twice per person. Every adapter names a person presence says nothing about the same way, `User <id>` in orange.

Each editor has its own idle timers and carets, so destroying one of two editors made from one extension leaves the other's; an adapter's are shared by the editors on its awareness, and cleared when the last of them is destroyed.

A caret is made in the editor's document; y-prosemirror and loro-prosemirror build theirs with no view, so in the page's, as their own are.

Each editor's caret activity is its plugin view's. Who moved is worked out by `setCollaborators` and carried on its effect, rather than kept as a per-transaction `moved` list in plugin state, so an edit that moves a cursor along doesn't show the name.
