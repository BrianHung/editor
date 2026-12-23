# @editor-components/collaboration

Other people's cursors in a ProseMirror editor: a caret in each person's color with their name, their tinted selection, and who is in the document. It only draws decorations and never changes the document.

The core takes people with positions in this document. Adapters for Yjs, Loro and Automerge share this editor's cursor and place everyone else's. Each adapter is its own entry point, so only the one you use is imported.

## Installation

```bash
npm install @editor-components/collaboration
```

Each adapter's libraries are optional peer dependencies. Install the ones for your binding.

## Remote changes and undo

Each adapter's `…Sync()` (`yjsSync`, `loroSync`, `automergeSync`) is its binding's sync plugin, and marks transactions that carry a peer's edit. `isRemoteTransaction(tr, state)` from `@editor-components/core/binding` detects them. Block ids, comments and suggest mode ignore them.

Undo and redo from this editor's undo manager (`yjsSync.undo`, y-prosemirror's `yUndoPlugin`; `LoroUndoPlugin`) count as local edits: `isRemoteTransaction` is false, and core's `isHistoryTransaction(tr, state)` is true. So comments restore their anchors, and suggest mode withdraws a suggestion instead of suggesting the undo. An undo in another editor on the same document arrives as a peer's change. An undo applies in every mode, so an Undo button enabled in `"comment"` or `"view"` mode keeps the editor in step. Automerge has no undo manager; it uses the editor's `history`, which runs only in modes that edit.

y-prosemirror and loro-prosemirror don't store marks on non-text nodes, such as a block suggested for deletion. `yjsSync` and `loroSync` store them in an attribute (`nodeMarksAsAttrs` from `@editor-components/core/binding`), so block suggestions reach every peer. `withNodeMarks(doc)` restores them in a document read outside an editor. Automerge keeps no marks on blocks (`keepsBlockMarks`). There, suggest mode refuses edits it would record as block marks, such as Turn into, with a `review/block-marks-not-kept` warning. Typing and breaks are still suggested.

The options are the library's own types: y-prosemirror's `ySyncPlugin` options (`YjsSyncOptions`) and loro-prosemirror's `LoroSyncPluginProps`.

## Yjs

`yjsSync(fragment, options?)` is y-prosemirror's `ySyncPlugin`. `yjsSync.cursors` is its `yCursorPlugin`, drawing this package's caret and selection:

```ts
import { yjsSync.cursors, yjsSync } from "@editor-components/collaboration/yjs";
import { union } from "@editor-components/core";
import { basicSetup } from "@editor-components/basic";

const extension = union(
  basicSetup(),
  yjsSync(fragment),
  yjsSync.cursors({ awareness, user: { name: "Ada", color: "#2383e2" } }),
);
```

`user` is written to the awareness's `user` field. Leave it out if your provider sets it.

`yjsSync.undo()` is y-prosemirror's `yUndoPlugin` as the editor's undo and redo, so ⌘Z takes back only this person's changes. y-prosemirror destroys its undo manager whenever the editor's plugin views are drawn again, as they are when the editor is reconfigured (a compartment that adds the connection); `yjsSync.undo` keeps it until no editor draws it.

When another peer deletes the node in a node selection, y-prosemirror throws and skips the change. `yjsSync` draws it, with the selection turned into a text selection.

`yjsSync.positions()`, after `yjsSync`, uses Yjs relative positions to keep tracked positions, such as a comment's ends, exact through peers' changes and undo. Without it, positions come from a document diff, which can guess wrong next to a repeated character.

## Loro

`loroSync({ doc })` is loro-prosemirror's `LoroSyncPlugin`. `loroSync.cursors` is its `LoroEphemeralCursorPlugin`, drawing this package's caret and selection from the `CursorEphemeralStore` your network syncs:

```ts
import { union } from "@editor-components/core";
import { basicSetup } from "@editor-components/basic";
import { loroSync.cursors, loroSync } from "@editor-components/collaboration/loro";
import { LoroDoc } from "loro-crdt";
import { CursorEphemeralStore, type LoroDocType } from "loro-prosemirror";

const doc: LoroDocType = new LoroDoc();
const store = new CursorEphemeralStore(doc.peerIdStr);
const extension = union(
  basicSetup(),
  loroSync({ doc }),
  loroSync.cursors({ store, user: { name: "Ada", color: "#2383e2" } }),
);
```

A change kept out of the history (`skipHistory`), such as an upload's address or a link's title, is also kept out of `LoroUndoPlugin`'s undo.

## Automerge

`automergeSync({ handle, path, adapter })` is @automerge/prosemirror's `syncPlugin`, using the editor's own node and mark types. The plugin can draw several changes that arrive together wrongly, so each peer's change is checked against the replica, and blocks that differ are replaced with the replica's.

`automergeSync.cursors` sends this editor's selection over automerge-repo's `Presence` as Automerge cursors, which stay with the text through others' edits. It draws everyone else's, with the same handle, path and adapter:

```ts
import { union } from "@editor-components/core";
import { Presence } from "@automerge/automerge-repo";
import { automergeSync.cursors, automergeSync } from "@editor-components/collaboration/automerge";

const presence = new Presence({ handle });
presence.start({ initialState: { user: { name: "Ada", color: "#2383e2" } } });

const extension = union(
  automergeSync({ handle, path, adapter }),
  automergeSync.cursors({ handle, path, adapter, presence }),
);
```

It reads each peer's `user` and `cursor` channels, and writes this editor's `cursor` while it has focus (`null` after). `presence` may be any object with `Presence`'s `broadcast`, `getLocalState`, `getPeerStates`, `on` and `off`.

Loro and Automerge have no `yjsSync.positions`. Tracked positions are mapped through each peer's change (by a diff of the document before and after). This can guess wrong next to a repeated character, and an undo that restores text doesn't restore positions inside it.

## Positions of your own

With another binding, or your own presence, give the core people with positions in the current document:

```ts
import { union } from "@editor-components/core";
import { basicSetup } from "@editor-components/basic";
import { collaborationCursors, collaborationCursors.set } from "@editor-components/collaboration";

const extension = union(basicSetup(), collaborationCursors());

collaborationCursors.set([
  { id: "ada", name: "Ada", color: "#2383e2", anchor: 12, head: 12 },
  { id: "grace", name: "Grace", color: "#d44c47", anchor: 20, head: 31 },
])(view.state, view.dispatch);
```

`collaborationCursors.set(list)` replaces everyone, without changing the document or adding an undo step. Between updates, cursors move with each edit. A person without `anchor` and `head` is present but has no cursor in this document.

## Presence

`collaborationCursors.collaboratorsOf(state)` lists the other people as `{ id, name, color, anchor?, head? }`, or returns null without the extension. With an adapter, it lists everyone in the awareness, store or presence. The Yjs and Loro adapters leave positions out, since their plugins place the carets.

`useCollaborators()`, from `@editor-components/collaboration/react`, gives the same list in a component. It re-renders only when someone arrives, leaves, or changes name or color:

```tsx fragment
function Avatars() {
  return useCollaborators().map((c) => <span key={c.id} title={c.name} style={{ background: c.color }} />);
}
```

## Options

Every cursors extension (`yjsSync.cursors`, `loroSync.cursors`, `automergeSync.cursors`, `collaborationCursors`) takes `idleAfter`: how long, in ms, a name stays after its person last moved or typed. The default is 3000. Each adapter counts typing as activity.

## Styling

`@editor-components/collaboration/styles.css` styles the carets with these tokens, from `tokens.css`:

Each caret and selection sets `--editor-collab-color` to its person's color. A caret is a 2px line under a label of white 11px text. A selection is tinted at a quarter strength. To style them yourself, select the attributes:

```html
<span data-slot="collaborator-caret" data-collaborator="ada" aria-hidden="true">
  <span data-slot="collaborator-label">Ada</span>
</span>
<span data-collaborator-selection data-collaborator="ada">selected text</span>
```

The caret has `data-idle` after `idleAfter` without activity. The default styles then fade the name and show it on hover.

## Accessibility

Carets are `aria-hidden`, so names aren't read as text, and movement isn't announced. Show who is present as text elsewhere, with `useCollaborators()`.
