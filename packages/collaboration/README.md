# @editor-components/collaboration

Other people's cursors in a ProseMirror editor: a caret in each person's color with their name above it, their selection tinted in the same color, and who is in the document. It draws decorations only and never changes the document.

The core takes people with positions in this document. Adapters for Yjs, Loro and Automerge publish this editor's cursor and resolve everyone else's, each on its own entry, so only the binding you use is imported.

## Installation

```bash
npm install @editor-components/collaboration
```

Each adapter's libraries are optional peer dependencies: install the ones for your binding.

Each adapter's `…Sync()` (`yjsSync`, `loroSync`, `automergeSync`) is its binding's sync plugin, with the transactions that bring in another peer's edit known as theirs: `isRemoteTransaction(tr, state)` from `@editor-components/core/binding` says so, the same for every binding, and the packages that write in response to an edit (block ids, comments, the suggest mode) leave those alone.

An undo or redo of this editor's own undo manager (Yjs's `yUndoPlugin`, Loro's `LoroUndoPlugin`) is this editor's edit, not another peer's, though the binding applies it the same way: `isRemoteTransaction` is false for it and core's `isUndoRedo(tr, state)` (in `@editor-components/core/internal`, which the packages share) true, as for prosemirror-history's undo. So comments report the anchors an undo puts back, and the suggest mode takes back what it suggested rather than suggesting the undo. Another editor's undo on the same document (a split view, a preview beside the editor) is that editor's, so it arrives here as a peer's change. An undo the binding has applied to the shared document is let through in every mode: an app's own Undo button left enabled in `"comment"` or `"view"` mode keeps the editor in step with the document. Automerge has no undo manager: its undo is the editor's history (`history`), which runs only in a mode that edits.

Marks on nodes other than text (a block suggested for deletion, a bold mention) are a part of a node that y-prosemirror and loro-prosemirror don't write. `yjsSync` and `loroSync` write each node's marks to an attribute as well (`nodeMarksAsAttrs` from `@editor-components/core/binding`), and put them back from it when they draw another peer's change, so a block suggestion reaches every peer as a suggestion. A document read from the replica outside an editor gets them back with `withNodeMarks(doc)`. Automerge's blocks carry attributes only as the adapter maps them, and the nodes around them none: `automergeSync` says it keeps no marks on blocks (the `keepsBlockMarks` facet in `@editor-components/core/internal`), and the suggest mode refuses an edit it would record as one (a Turn into, a paste over blocks), with a `review/block-marks-not-kept` warning; typing and an inserted break are still suggested.

The binding's options are its library's own types (`YjsSyncOptions` is y-prosemirror's `ySyncPlugin` options, `loroSync` takes loro-prosemirror's `LoroSyncPluginProps`), so a major of y-prosemirror or loro-prosemirror (a minor, while it is 0.x) that this package moves to is a major of this package (docs/releasing.md, "What a version promises").

## Yjs

`yjsSync(fragment, options?)` is y-prosemirror's `ySyncPlugin`. `yjsCursors` is its `yCursorPlugin`, drawing this package's caret and selection:

```ts
import { yjsCursors, yjsSync } from "@editor-components/collaboration/yjs";
import { union } from "@editor-components/core";
import { basicSetup } from "@editor-components/basic";

const extension = union(
  basicSetup(),
  yjsSync(fragment),
  yjsCursors({ awareness, user: { name: "Ada", color: "#2383e2" } }),
);
```

`user` is written to the awareness's `user` field; leave it out if your provider sets it.

y-prosemirror throws where a node selection's node was deleted by another peer, and never draws that change (docs/upstream/y-prosemirror-node-selection.md): `yjsSync` draws it again with the selection restored as text.

`yjsPositions()`, after `yjsSync`, finds the positions other packages keep (a comment's ends, through core's `keptPositions`) again after another peer's change and after Yjs's own undo, through Yjs relative positions. Without it they are found by a diff of the document, which can only guess beside a repeated character, and loses text an undo puts back.

## Loro

`loroSync({ doc })` is loro-prosemirror's `LoroSyncPlugin`. `loroCursors` is its `LoroEphemeralCursorPlugin`, drawing this package's caret and selection, with the `CursorEphemeralStore` your network syncs:

```ts
import { union } from "@editor-components/core";
import { basicSetup } from "@editor-components/basic";
import { loroCursors, loroSync } from "@editor-components/collaboration/loro";
import { LoroDoc } from "loro-crdt";
import { CursorEphemeralStore, type LoroDocType } from "loro-prosemirror";

const doc: LoroDocType = new LoroDoc();
const store = new CursorEphemeralStore(doc.peerIdStr);
const extension = union(
  basicSetup(),
  loroSync({ doc }),
  loroCursors({ store, user: { name: "Ada", color: "#2383e2" } }),
);
```

A change kept out of the history (`skipHistory`: an upload's address, a link's title, blocks moved to another page) is kept out of `LoroUndoPlugin`'s undo too. loro-prosemirror commits every change under one origin, so `loroSync` commits such a change under one of its own and has the editor's `LoroUndoPlugin` exclude it (docs/upstream/loro-prosemirror-history-origin.md).

## Automerge

`automergeSync({ handle, path, adapter })` is @automerge/prosemirror's `syncPlugin`, its adapter pointed at the editor's own node and mark types. The plugin marks nothing on what it dispatches, so it is handed the handle through one that notes when it applies another peer's change. It draws several changes that arrive together wrong, or throws on them (docs/upstream/automerge-prosemirror-batches.md), so each peer's change it draws is checked against the document the replica holds, and the blocks that differ replaced with the replica's. `automergeCursors` sends this editor's selection over automerge-repo's `Presence` as Automerge cursors, which stay with the text through other people's edits, and draws everyone else's, with the same handle, path and schema adapter:

```ts
import { union } from "@editor-components/core";
import { Presence } from "@automerge/automerge-repo";
import { automergeCursors, automergeSync } from "@editor-components/collaboration/automerge";

const presence = new Presence({ handle });
presence.start({ initialState: { user: { name: "Ada", color: "#2383e2" } } });

const extension = union(
  automergeSync({ handle, path, adapter }),
  automergeCursors({ handle, path, adapter, presence }),
);
```

It reads the `user` and `cursor` channels of each peer's state, and writes this editor's `cursor` while it has focus (`null` once it loses it). `presence` may be anything with `Presence`'s `broadcast`, `getLocalState`, `getPeerStates`, `on` and `off`.

Loro and Automerge have no counterpart to `yjsPositions`: the positions other packages keep are found again by mapping another peer's change (`changedMapping` in `@editor-components/core/internal`), which beside a repeated character can only guess, and an undo that puts deleted text back doesn't put them back inside it.

## Positions of your own

With another binding, or your own presence, give the core people with positions in the current document:

```ts
import { union } from "@editor-components/core";
import { basicSetup } from "@editor-components/basic";
import { collaborationCursors, setCollaborators } from "@editor-components/collaboration";

const extension = union(basicSetup(), collaborationCursors());

setCollaborators([
  { id: "ada", name: "Ada", color: "#2383e2", anchor: 12, head: 12 },
  { id: "grace", name: "Grace", color: "#d44c47", anchor: 20, head: 31 },
])(view.state, view.dispatch);
```

`setCollaborators(list)` replaces everyone, with no document change and nothing for undo. Between updates, cursors move with every edit. A person without `anchor` and `head` is here without a cursor in this document.

## Presence

`collaboratorsOf(state)` lists the other people, `{ id, name, color, anchor?, head? }`, or is null without the extension. With an adapter, it lists everyone in the awareness, store or presence; the Yjs and Loro adapters leave positions out, since their plugins place the carets.

`useCollaborators()`, from `@editor-components/collaboration/react`, gives the same list in a component and re-renders only when someone arrives, leaves or changes their name or color:

```tsx fragment
function Avatars() {
  return useCollaborators().map((c) => <span key={c.id} title={c.name} style={{ background: c.color }} />);
}
```

## Options

Every cursors feature (`yjsCursors`, `loroCursors`, `automergeCursors`, `collaborationCursors`) takes `idleAfter`: how long, in ms, a name stays after its person last moved or typed. Default 3000. Each editor keeps its own timers, cleared when it is destroyed. Each adapter counts typing too, though typing at a caret leaves the binding's cursor where it was: Yjs and Loro by who wrote what arrives, Automerge by sending the cursor again after each edit.

## Styling

`@editor-components/collaboration/styles.css` styles the carets with these tokens, from `tokens.css`:

| Token | Default |
|---|---|
| `--editor-collab-caret-width` | `2px` |
| `--editor-collab-label-foreground` | `#ffffff` |
| `--editor-collab-label-font-size` | `11px` |
| `--editor-collab-label-font-weight` | `500` |
| `--editor-collab-label-line-height` | `16px` |
| `--editor-collab-label-padding` | `0 4px` |
| `--editor-collab-label-radius` | `3px 3px 3px 0` |
| `--editor-collab-label-transition` | `opacity 150ms ease` |
| `--editor-collab-selection-mix` | `25%` (how much of the color tints a selection) |

Each caret and selection sets `--editor-collab-color` to its person's color. To style them yourself, select the attributes:

```html
<span data-slot="collaborator-caret" data-collaborator="ada" aria-hidden="true">
  <span data-slot="collaborator-label">Ada</span>
</span>
<span data-collaborator-selection data-collaborator="ada">selected text</span>
```

The caret has `data-idle` once its person has neither moved nor typed for `idleAfter`; the default styles fade the name then and show it on hover.

## Accessibility

Carets are `aria-hidden`, so names aren't read as part of the text, and nothing is announced when someone moves. Show who is here elsewhere, as text, with `useCollaborators()`.
