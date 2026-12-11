# @editor-components/block-selection

Blocks selected as blocks, rather than as their text, in an [@editor-components](https://editor-components.brianhung.me) editor.

```sh
npm install @editor-components/block-selection
```

```ts
import { union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/extensions/basic";
import { defineBlockSelection } from "@editor-components/block-selection";

const extension = union(defineBasicExtension(), defineBlockSelection());
```

- Escape selects the block with the cursor. Shift+↑ and Shift+↓ grow and shrink the selection, ↑ and ↓ select the block above or below, Shift-click selects up to a block, and ⌘A twice selects every block.
- Pressing in the margin beside or between blocks and dragging selects the blocks the box crosses; held near the top or bottom of the visible page, the box scrolls it. A press there without a drag is a click: the editor's own click handlers see it first (`defineClickBelow` starts a block below the last one), and otherwise the cursor goes to the end of the nearest block. Turn it off with `{ marquee: false }`.
- Delete and Backspace delete the blocks, copy and cut take them whole, and `defineBlockActions`' keys (⌘D, ⌘⇧↑, ⌘⇧↓) duplicate and move them. Return goes back to the text. Typing a character does nothing, as in Notion, so a stray key after Escape can't erase the block; pass `{ typingReplaces: true }` for it to replace the blocks.
- Each selected block gets `data-block-selected`, which `content.css` shades with `--editor-block-selection`.
- The text's own selection is hidden while blocks are selected, so a live region says how many are ("3 blocks selected"). Pass `announce: (count) => string` for other words, or `false` to say nothing.
- Another peer's edit maps the selection: blocks inserted before or after it stay outside, and edits inside it keep its blocks selected.

`BlockSelection` is a ProseMirror `Selection`: `BlockSelection.create(doc, anchor, head)` selects from one block to another, and `selection.blocks` lists them. `keepBlockSelection(command)` runs a command for selected text (a block type, a color) on each selected block and keeps them selected. The command gets no view, since it runs on a state the view doesn't show.

| Command | Does |
|---|---|
| `selectBlocks(anchor, head?)` | Selects the blocks from the one starting at `anchor` to the one starting at `head`. |
| `selectBlockAtCursor()` | Selects the block with the cursor (Escape). |
| `extendBlockSelection(dir)` | Grows or shrinks the selection at its head, up (`-1`) or down (`1`). |
| `moveBlockSelection(dir)` | Selects the block above or below. |
| `selectAllBlocks()` | Selects every block, once the block's text is all selected. |
| `editBlockSelection()` | Puts the cursor at the end of the last block (Enter). |
| `deleteBlockSelection()` | Deletes the selected blocks. |

`@editor-components/block-selection/react` adds `useSelectedBlocks()`: the selected blocks and their count, or null.
