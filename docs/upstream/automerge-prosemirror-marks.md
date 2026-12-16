# Draft: a mark toggled while other peers' typing is in flight leaves the editor and its document apart

Not filed; filing needs the user's yes. For `@automerge/prosemirror`, against 0.2.0.
`test/fuzz/automerge-marks.test.ts` reproduces it as a `test.fails` (the collaboration fuzz's
SEED=104 at FUZZ_RUNS=200, shrunk to 13 actions), so it turns red when a release fixes it. Until
then the fuzz toggles no marks among three Automerge peers (`markPeers: 2` in `test/fuzz/collab.ts`);
two peers, and Yjs and Loro with three, keep them.

---

**Title:** With three peers, the editor and the Automerge document disagree on text order after a mark

### What happens

Three editors share one text through `syncPlugin`. Each types in the same paragraph; one also
undoes and redoes its typing (the editor's own history: ordinary ProseMirror transactions), and
one toggles `strong` over part of the paragraph while the others' changes are still on their way.
Once every change is delivered, one editor shows `Threcccccce` while its own Automerge document's
spans read `Tcccccchree`: the inserts are in a different place in the editor than in the document
it is synced to. Every editor's document converges; the editor drawing one of them does not.

### Why we think it is the binding's

The check is between one peer's `view.state.doc` and `pmDocFromSpans(adapter, A.spans(doc, path))`
of the same peer's document, after everything is delivered. Our side only wraps the handle to tag
the transactions `syncPlugin` dispatches while applying a remote change (an effect on the
transaction, which changes no step), and the history plugin makes plain transactions the binding
turns into changes like any other. The same runs without the mark toggle pass 300 seeds, and with
two peers they pass with it, which points at how a mark patch is applied while concurrent splices
in its block are being mapped.

### Repro

`npx vitest run fuzz/automerge-marks.test.ts` in `test/`, after removing `test.fails`; the actions are
in the file.
