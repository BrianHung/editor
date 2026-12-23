# @editor-components/block-ids

Gives each block a stable id. The id is the node's `id` attribute, so it is saved with the document's JSON. In the DOM it is `data-block-id`.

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

By default, every textblock and every block that holds blocks gets an id: paragraphs, headings, list items, lists, quotes. Leaf blocks, such as a horizontal rule, and the `doc` node don't.

## Keeping ids unique

After each edit, a block without an id gets one, and a block with a duplicate id gets a new one:

- **Split.** Return keeps the id on the first half and gives the second a new one. At the start of a block, the id stays with the text and the new empty line gets the new one.
- **Paste and duplicate.** The copy gets a new id, wherever it lands.
- **Change of type.** A paragraph made a heading with `setBlockType` keeps its id.
- **Undo.** A restored block gets its old id back, unless another block has taken it since.

Existing ids are kept. Blocks loaded without one get an id at the first edit.

## Collaboration

Only the peer that makes a block gives it an id. block-ids never assigns or changes ids in a remote transaction, so every peer sees the same ids. When two people split or paste at once, each gives an id to the block they made, and both copies agree.

block-ids detects remote transactions with `isRemoteTransaction` from `@editor-components/core/binding`. The `yjsSync`, `loroSync` and `automergeSync` bindings in `@editor-components/collaboration` register theirs. Your own binding marks each transaction with the `remoteEffect` effect, or registers its plugin key with `remoteTransaction`. Both are in `@editor-components/core/binding`; see core's Collaboration section.

```ts fragment
view.dispatch(StateEffect.add(tr, remoteEffect.of(true)));
```

Without the mark, each peer would give the same new block a different id.

A merge can leave a duplicate id, as when two people move the same block at once. It can also leave a block without one, from a peer that doesn't run block-ids. The next edit on any peer repairs it: the first block keeps the id and the other gets a new one. If two peers repair at once, the sync keeps the later id. This is the only case where an id changes after it is given.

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

blockIds.blockOf(state, "3f9a0c1e2b4d"); // { node, pos } or null
blockIds.at(state); // the id of the innermost block around the cursor
blockIds.at(state, pos);
```

Both read only the node types the extension gives ids, so an `id` attribute on another node is ignored. Without the extension they find nothing. In `blockIds.blockOf`'s result, `pos` is the position before the block, as `tr.setNodeAttribute(pos, …)` and `NodeSelection.create(doc, pos)` take.

## License

MIT
