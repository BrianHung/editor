# Draft: `addToHistory: false` is undone by `LoroUndoPlugin`

Not filed; filing needs the user's yes. For `loro-prosemirror`, against 0.4.4.
`packages/collaboration/test/loro-skip-history.test.ts` is the regression; until a release takes
this, `defineLoroSync` (`packages/collaboration/src/loro.ts`) works around it at the binding's seam.

---

**Title:** Let a transaction kept out of the history (`addToHistory: false`) be kept out of the `UndoManager`

### What happens

ProseMirror's convention for a change undo should step over is the `addToHistory: false` meta:
prosemirror-history skips it, and y-prosemirror commits it to Yjs with `addToHistory: false` in the
transaction's meta, which `yUndoPlugin`'s `UndoManager` doesn't capture. `LoroSyncPlugin` commits
every change under one origin, `"loroSyncPlugin"` (`updateLoroToPmState`), and `LoroUndoPlugin`'s
`UndoManager` excludes only `"sys:init"`. So an undo takes back a change the app kept out of the
history: an upload's address going into its block, a link's fetched title, or blocks moved to
another document, which come back while the other document keeps them too.

### Repro

A page of "Keep", "Move me" and "Tail", bound with `LoroSyncPlugin` and `LoroUndoPlugin`. Type "!"
after "Keep"; then delete "Tail" in a transaction with `setMeta("addToHistory", false)`; then
`undo`. Expected: `Keep`, `Move me`. Actual: `Keep`, `Move me`, `Tail`.

### Proposal

Commit a write whose transactions all carry `addToHistory: false` under an origin of its own (say
`"loroSyncPlugin:skip-history"`), and have `LoroUndoPlugin` exclude it with
`addExcludeOriginPrefix`, as it does `"sys:init"`. Or, more generally, take the commit's origin from
an option (`commitOrigin?: (transactions) => string`), so a binding can choose it.

### What we do meanwhile

`defineLoroSync` hands `LoroSyncPlugin` the document behind a proxy whose `commit` swaps the
origin for one of ours when every change since the last write skipped the history, and adds that
origin to the `UndoManager` of the editor's `LoroUndoPlugin` with `addExcludeOriginPrefix`.
