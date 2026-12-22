# @editor-components/block-selection

Selects whole blocks, rather than their text, in an [@editor-components](https://editor-components.brianhung.me) editor.

```sh
npm install @editor-components/block-selection
```

```ts
import { union } from "@editor-components/core";
import { basicSetup } from "@editor-components/basic";
import { blockSelection } from "@editor-components/block-selection";

const extension = union(basicSetup(), blockSelection());
```

- Escape selects the block with the cursor. Shift+↑ and Shift+↓ grow and shrink the selection, and ↑ and ↓ select the block above or below. Shift-click selects up to a block, and ⌘A twice selects every block.
- Dragging from the margin or the editor's padding draws a box that selects the blocks it crosses. A box only in the padding selects none. Near the top or bottom of the window, the box scrolls. A press there without a drag is a click: the editor's click handlers see it first, and otherwise the cursor goes to the end of the nearest block. Turn the box off with `{ marquee: false }`.
- Delete and Backspace delete the blocks. Copy and cut take them whole. `blockActions`' keys (⌘D, ⌘⇧↑, ⌘⇧↓) duplicate and move them. Return goes back to the text.
- Typing a character does nothing, so a stray key after Escape can't erase the blocks. Pass `{ typingReplaces: true }` to have typing replace them. Input methods can't erase them either: a composition starts at the end of the last block, or, with `typingReplaces`, in an empty block in their place. On Android, typing does nothing and Backspace deletes the blocks.
- Each selected block gets `data-block-selected`, which `@editor-components/block-selection/styles.css` shades with `--editor-selected`.
- The text selection is hidden while blocks are selected, so a live region announces the count ("3 blocks selected"). The text is a phrase (`"$1 blocks selected"`) that you translate with core's `phrases` facet. `announce: false` turns it off.
- Another peer's edit maps the selection: blocks inserted before or after it stay outside, and edits inside it keep its blocks selected.

`BlockSelection` is a ProseMirror `Selection`, exported the way prosemirror-state exports `NodeSelection`. `BlockSelection.create(doc, anchor, head?)` selects from the block at `anchor` to the sibling at `head`, upward when `head` is before `anchor`. Positions that don't start sibling blocks throw a `RangeError`. For arbitrary positions, such as a peer's or a saved one, use `BlockSelection.between($anchor, $head)`, like `TextSelection.between`. It selects the sibling blocks containing both positions in their nearest shared parent that holds blocks, keeping the direction. It returns null only when a position between blocks has nothing to select. In JSON it is `{ type: "block", anchor, head }`, which `Selection.fromJSON` and `EditorState.fromJSON` read back.

```ts
import { BlockSelection } from "@editor-components/block-selection";

view.dispatch(view.state.tr.setSelection(BlockSelection.create(view.state.doc, from, to)));
```

`isBlockSelection(selection)` checks for a block selection and narrows the type to `BlockSelection`. Its `blocks` lists the selected blocks and their positions; `anchorBlock` and `headBlock` are where it started and where it grew to. `keepBlockSelection(command)` runs a text command, such as a block type or a color, on the selected blocks' text and keeps them selected. It dispatches the command's own transaction, with its meta and effects. Called without `dispatch`, it only reports whether the command applies.

`@editor-components/block-selection/react` adds `useSelectedBlocks()`, which returns the selected blocks and their count, or null.
