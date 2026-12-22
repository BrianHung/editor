# @editor-components/block-ids

Stable ids on blocks. Each id is kept in the node's own `id` attribute, so it travels with the document as plain ProseMirror JSON, and it is written to the DOM as `data-block-id`.

## Installation

```bash
npm install @editor-components/block-ids
```

## Usage

```ts
import { union } from "@editor-components/core";
import { basicSetup } from "@editor-components/basic";
import { blockIds } from "@editor-components/block-ids";

const extension = union(basicSetup(), blockIds());
```

By default every textblock and every block that holds other blocks gets an id: paragraphs, headings, list items, lists, quotes. Leaf blocks such as a horizontal rule and the `doc` node don't.

## Keeping ids unique

After each edit, a block without an id gets one, and a block whose id another block already has gets a new one:

- **Split.** Pressing Return keeps the id on the first half and gives the second half a new one. At the very start of a block, the id stays with the text and the empty line above gets the new one.
- **Paste and duplicate.** The copy gets a new id, and the original keeps its own, whether the copy lands before or after it.
- **Change of type.** A paragraph made a heading with `setBlockType` keeps its id.
- **Undo.** A restored block gets its old id back, unless another block has taken it since.

Ids already in a document are kept as they are. Blocks loaded without one get an id with the first edit.

## Collaboration

Only the peer that makes a block gives it an id. Another peer's edit arrives with the ids its writer gave, and block-ids never assigns or changes an id in a transaction that brings one in, so the ids a peer gives reach every other peer unchanged. Two people splitting or pasting at once each mint one id for the block they made, and both copies of the document end up with the same ones.

block-ids tells a remote transaction with `isRemoteTransaction` from `@editor-components/core/binding`. `@editor-components/collaboration`'s `yjsSync`, `loroSync` and `automergeSync` register their bindings' transactions. A binding of your own marks each transaction it dispatches with the `remoteEffect` effect, or is recognised by its own plugin key through `remoteTransactions` (both in `@editor-components/core/internal`; see core's Collaboration section):

```ts fragment
view.dispatch(Effect.add(tr, remoteEffect.of(true)));
```

Without the mark, every peer would treat a remote edit as its own and give the same new block a different id.

Merging can leave a repeated id that no single peer wrote (two people moved the same block at once, so the merge holds it twice) or a block without one (written by a peer that doesn't run block-ids). The next edit made on any peer repairs it: the first block in the document keeps the id and the other gets a new one, which reaches the other peers like any edit. If two peers edit before either repair arrives, both mint one and the sync keeps the later; that's the one case an id can change after it was given.

## Options

```ts fragment
blockIds({
  // Names, or a test of each node type. Default: textblocks and blocks that hold blocks.
  types: ["paragraph", "heading", "list_item"],
  // A new id. Default: 12 random hex characters.
  generateId: () => crypto.randomUUID(),
});
```

## Finding blocks

```ts
import { blockIds } from "@editor-components/block-ids";

blockIds.find(state, "3f9a0c1e2b4d"); // { node, pos } or null
blockIds.at(state); // the id of the innermost block around the cursor
blockIds.at(state, pos);
```

Both read the types that carry ids from the extension's plugin, so an `id` attribute on another node isn't taken for a block id; without the extension they find nothing. `pos` in `blockIds.find`'s result is the position before the block, the one `tr.setNodeAttribute(pos, …)` and `NodeSelection.create(doc, pos)` take.

## License

MIT
