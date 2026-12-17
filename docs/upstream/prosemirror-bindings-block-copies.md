# Draft: a split or a join is written as a copy, so concurrent edits leave text twice

Not filed; filing needs the user's yes. For `y-prosemirror` (1.3.7) and `loro-prosemirror` (0.4.4),
one issue each. `test/fuzz/block-copies.test.ts` reproduces all three with only the library, its
CRDT and prosemirror-schema-basic, as `test.fails`, so each turns red when a release fixes it. Found
by the collaboration fuzz once it asserted that no text bookkeeping writes ever shows twice
(SEED=248 with two Yjs peers, SEED=357 with Yjs and Loro pages, at FUZZ_RUNS=1000).

---

**Title:** a join or split is written as text copied between blocks, so concurrent edits duplicate it

### What happens

Neither binding has a move. Joining two paragraphs writes the second one's text into the first as new
text and deletes it where it was; splitting a paragraph does the reverse. So text that one peer moves
between blocks this way is new text, and a concurrent edit that keeps or restores the original keeps
both:

1. Paragraphs `x`, `y`, `z0z`. Ada joins `z0z` into `y` and undoes it; meanwhile Bob deletes `y`,
   joining `z0z` into `x`. Ada's undo restores the original `z0z`, and Bob's copy stays: the page
   reads `xz0z`, `z0z`. Both libraries.
2. (y-prosemirror) Ada splits `z0z` after `z0`; meanwhile Bob puts an image after `z0`. Bob's edit is
   written as the text after the image deleted and inserted again, so Ada's split, which copied
   that `z` to a new paragraph, and Bob's rewrite both keep it: `z0`, image, `z`, then `z`.

### Proposal

Write a split or a join as a move of the text where the CRDT has one (Loro's movable tree; for Yjs,
a split that keeps the original items in the block they stay in and moves only the boundary), and
write an inline insertion as an insertion, not a rewrite of what follows.

### What we do meanwhile

Nothing in the bindings: the copies come from how each library writes a step. The collaboration
fuzz asserts for every binding that no undo or redo leaves anything bookkeeping wrote twice across
the page and the pages blocks were moved to, and for Automerge that nothing ever does; for Yjs and
Loro, text left twice when edits made at once meet is these issues (`copies` in
`test/fuzz/collab.ts`). It also found the same copy meeting a move: Ada joins a block into the one
before while Bob moves it to another page, and Ada's copy stays on this one.
