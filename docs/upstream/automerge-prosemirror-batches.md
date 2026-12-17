# Draft: changes that arrive together are drawn wrong, or throw

Not filed; filing needs the user's yes. For `@automerge/prosemirror`, against 0.2.0.
`test/fuzz/automerge-batches.test.ts` reproduces it as a `test.fails` with only `@automerge/automerge`,
`@automerge/prosemirror` and `prosemirror-history` (the collaboration fuzz's SEED=332 with two
Automerge peers at FUZZ_RUNS=1000, shrunk to four edits), so it turns red when a release fixes it.
Audit 29's four failing two-peer seeds (332, 413, 875, 954) were all this: each passes when the
harness applies one change at a time in causal order. `defineAutomergeSync` works around it (below).

---

**Title:** `syncPlugin` draws several changes applied together wrong, or throws `Invalid content`

### What happens

Two editors share one text through `syncPlugin`. Bob bolds " two" in "One two". Meanwhile Ada types
in a list item below, deletes "ne two", and bolds the "O" that is left. Ada's three changes reach
Bob in one `applyChanges` (as a sync message carries them, or as changes held back until the one
they follow arrives are applied). `syncPlugin`'s `onPatch` draws the patches of all three at once,
and `amToPm` throws `TransformError: Invalid content for node list_item`, so Bob's editor never shows
the change. In other orders it doesn't throw but draws text elsewhere than Bob's document holds it
(`peer 0 shows what its replica doesn't hold` in our fuzz). Applied one change at a time, every case
draws right.

### Repro

```ts
const [ada, bob] = [peer(), peer()]; // each an EditorView with syncPlugin over its own copy
bob.view.dispatch(bob.view.state.tr.addMark(4, 8, schema.marks.strong.create()));
ada.view.dispatch(ada.view.state.tr.insertText("a", 14));
ada.view.dispatch(ada.view.state.tr.delete(2, 8));
ada.view.dispatch(ada.view.state.tr.addMark(1, 2, schema.marks.strong.create()));
bob.receive(ada.outbox.splice(0).flat()); // throws in amToPm
```

### Proposal

Draw a batch one change at a time (`A.diff` between the heads after each), or check the drawn
document against `pmDocFromSpans` of the result and replace what differs.

### What we do meanwhile

`defineAutomergeSync` checks each change the plugin dispatches against the document its replica
holds (`pmDocFromSpans`), and replaces the top-level blocks that differ; a change the plugin throws
on is drawn from that alone. With that, the fuzz also toggles marks among three Automerge peers,
which `automerge-prosemirror-marks.md`'s bug had kept it from.
