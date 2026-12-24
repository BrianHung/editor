# Draft: the sync plugin draws the whole document again whenever the plugins change

Not filed; filing needs the user's yes. For `y-prosemirror`, against 1.3.7. Found by the e2e
console guard: going offline in the collaboration example warned
`TextSelection endpoint not pointing into a node with inline content (doc)`.

---

**Title:** `ySyncPlugin`'s view re-renders from the fragment each time ProseMirror remakes it

### What happens

ProseMirror destroys and makes every plugin view again when the state's plugins change (a
reconfigured plugin, any compartment). `ySyncPlugin`'s `view` calls `binding._forceRerender()`
whenever no `mapping` was passed, so each such change replaces the whole document with one drawn
from the fragment, losing the mapping, node views' state and the selection: it is put back with
`TextSelection.create(doc, anchor, head)`, which for a node selection points between blocks and
warns.

### Proposal

Re-render only when the binding is new to the view, or the view's document isn't the one it last
drew; otherwise rebind (`initView`) and keep the mapping. Where it does put a selection back, use
`Selection.fromJSON` of the old selection's JSON when it fits, then `Selection.near`.

### What we do meanwhile

`yjsSync` wraps the plugin (`keptDrawing`): when its view is made again for a view whose document is
the one it last drew, `_forceRerender` is skipped for that call.
