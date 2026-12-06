# @editor-components/block-selection

Blocks selected as blocks, rather than as their text, in an [@editor-components](https://editor-components.brianhung.me) editor.

```sh
npm install @editor-components/block-selection
```

```ts
import { union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/extensions";
import { defineBlockSelection } from "@editor-components/block-selection";

const extension = union(defineBasicExtension(), defineBlockSelection());
```

- Escape selects the block with the cursor. Shift+↑ and Shift+↓ grow and shrink the selection, ↑ and ↓ select the block above or below, Shift-click selects up to a block, and ⌘A twice selects every block.
- Pressing in the margin beside or between blocks and dragging selects the blocks the box crosses; held near the top or bottom of the visible page, the box scrolls it. A press there without a drag is a click: the editor's own click handlers see it first (`defineClickBelow` starts a block below the last one), and otherwise the cursor goes to the end of the nearest block. Turn it off with `{ marquee: false }`.
- Delete and Backspace delete the blocks, typing replaces them, copy and cut take them whole, and `defineBlockActions`' keys (⌘D, ⌘⇧↑, ⌘⇧↓) duplicate and move them. Return goes back to the text.
- Each selected block gets `data-block-selected`, which `content.css` shades with `--editor-block-selection`.

`BlockSelection` is a ProseMirror `Selection`: `BlockSelection.create(doc, anchor, head)` selects from one block to another, and `selection.blocks` lists them. `keepBlockSelection(command)` runs a command for selected text (a block type, a color) on each selected block and keeps them selected.

`@editor-components/block-selection/react` adds `useSelectedBlocks()`: the selected blocks and their count, or null.
