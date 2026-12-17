# Draft: a node selection whose node another peer deleted throws, and the change is never drawn

Not filed; filing needs the user's yes. For `y-prosemirror`, against 1.3.7. The collaboration
fuzz found it once suggesting peers could edit blocks (a refused edit selects the struck block):
Yjs page peers, SEED=41 at FUZZ_RUNS=100. `defineYjsSync` works around it (below).

---

**Title:** `restoreRelativeSelection` throws when a selected node was deleted by another peer

### What happens

An editor has a `NodeSelection` (an image, a block). Another peer's update deletes that node, and
what follows its old place is the end of its parent. `ProsemirrorBinding._typeChanged` builds the
new document and calls `restoreRelativeSelection`, which resolves the selection's anchor and calls
`NodeSelection.create(tr.doc, anchor)`. There is no node after the anchor, so prosemirror-state
throws `Cannot read properties of null (reading 'nodeSize')` inside the Yjs observer: the update is
in the `Y.Doc`, but the editor never draws it, and the next local edit is written over a document the
editor no longer shows.

### Proposal

In `restoreRelativeSelection`, create a `NodeSelection` only where `tr.doc.resolve(anchor).nodeAfter`
is selectable, and otherwise fall back to `TextSelection.between` (or `Selection.near`).

### What we do meanwhile

`defineYjsSync` wraps the binding's fragment observer before the binding registers it: when drawing
a change throws with a node selection to restore, it draws it again with that selection restored as
text.
