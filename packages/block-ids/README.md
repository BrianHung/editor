# @editor-components/block-ids

Stable ids on blocks. Each id is kept in the node's own `id` attribute, so it travels with the document as plain ProseMirror JSON, and it is written to the DOM as `data-block-id`.

## Installation

```bash
npm i @editor-components/block-ids
```

## Usage

```ts
import { union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/extensions";
import { defineBlockIds } from "@editor-components/block-ids";

const extension = union(defineBasicExtension(), defineBlockIds());
```

By default every textblock and every block that holds other blocks gets an id: paragraphs, headings, list items, lists, quotes. Leaf blocks such as a horizontal rule and the `doc` node don't.

## Keeping ids unique

After each edit, a block without an id gets one, and a block whose id another block already has gets a new one:

- **Split.** Pressing Return keeps the id on the first half and gives the second half a new one. At the very start of a block, the id stays with the text and the empty line above gets the new one.
- **Paste and duplicate.** The copy gets a new id, and the original keeps its own, whether the copy lands before or after it.
- **Change of type.** A paragraph made a heading with `setBlockType` keeps its id.
- **Undo.** A restored block gets its old id back, unless another block has taken it since.

Ids already in a document are kept as they are. Blocks loaded without one get an id with the first edit.

## Options

```ts
defineBlockIds({
  // Names, or a test of each node type. Default: textblocks and blocks that hold blocks.
  types: ["paragraph", "heading", "list_item"],
  // A new id. Default: 12 random hex characters.
  generate: () => crypto.randomUUID(),
});
```

## Finding blocks

```ts
import { blockIdAt, findBlock } from "@editor-components/block-ids";

findBlock(state.doc, "3f9a0c1e2b4d"); // { node, pos } or null
blockIdAt(state.selection.$from); // the id of the innermost block around the cursor
blockIdAt(state, pos);
```

`pos` is the position before the block, the one `tr.setNodeAttribute(pos, …)` and `NodeSelection.create(doc, pos)` take.

## License

MIT
