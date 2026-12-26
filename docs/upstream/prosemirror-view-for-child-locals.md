# Draft: `DecorationSet.forChild` reads every local decoration for each child

Not filed; filing needs the user's yes. For `prosemirror/prosemirror-view`, against 1.45.0.
`packages/core/src/attributes.ts` works around it (`onlyOwn`).

---

**Title:** Redrawing a document with a node decoration on each top-level block is quadratic

### What happens

A plugin that puts a node decoration on each of the document's blocks (a class per block type)
makes every redraw cost the number of blocks squared: 2,000 blocks take about 5 ms a keystroke in
jsdom, against 0.1 ms without the decorations.

### Why

The drawing code asks the root set for each child's decorations (`forChild(offset, child)`). The
set finds the child's own set with a binary search, then scans all of its `local` decorations for
inline ones that cover the child. Node decorations on the document's children are all local to the
root, and none is inline, so the scan finds nothing, once per child.

### Ask

Skip the scan when the set has no inline local: keep a flag as the set is built (`local.some(InlineType.is)`),
or search `local`, which is sorted by position, for the first that ends after `start`.
