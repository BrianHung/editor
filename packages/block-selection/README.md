# @editor-components/block-selection

Blocks selected as blocks, rather than as their text, in an [@editor-components](https://editor-components.brianhung.me) editor.

```sh
npm install @editor-components/block-selection
```

```ts
import { union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/basic";
import { defineBlockSelection } from "@editor-components/block-selection";

const extension = union(defineBasicExtension(), defineBlockSelection());
```

- Escape selects the block with the cursor. Shift+↑ and Shift+↓ grow and shrink the selection, ↑ and ↓ select the block above or below, Shift-click selects up to a block, and ⌘A twice selects every block.
- Pressing in the margin beside or between blocks (or in the editor's own padding) and dragging selects the blocks the box crosses, measured against the editor's text inside its padding, so a box only in the padding above or below them selects none; held near the top or bottom of the visible page, the box scrolls it. A press there without a drag is a click: the editor's own click handlers see it first (`defineClickBelow` starts a block below the last one), and otherwise the cursor goes to the end of the nearest block. Turn it off with `{ marquee: false }`.
- Delete and Backspace delete the blocks, copy and cut take them whole, and `defineBlockActions`' keys (⌘D, ⌘⇧↑, ⌘⇧↓) duplicate and move them. Return goes back to the text. Typing a character does nothing, as in Notion, so a stray key after Escape can't erase the block; pass `{ typingReplaces: true }` for it to replace the blocks. Input the keys don't see can't erase them either: an IME composition starts at the end of the last block (or, with `typingReplaces`, in an empty block in their place), and Android's typing and deleting through the DOM does nothing or deletes the blocks. A desktop IME's keydown (229, `Process`) moves the cursor before its composition starts; Safari, which starts the composition first, is caught at `compositionstart`; and Android's keydown, 229 for every key, is left alone, so its Backspace reaches `beforeinput` and deletes the blocks. Both events are heard on the text in the capture phase, ahead of the view's own handlers (react-prosemirror's handle every `beforeinput`).
- Each selected block gets `data-block-selected`, which `@editor-components/block-selection/styles.css` shades with `--editor-block-selection`.
- The text's own selection is hidden while blocks are selected, so a live region says how many are ("3 blocks selected"). Pass `announce: (count) => string` for other words, or `false` to say nothing.
- Another peer's edit maps the selection: blocks inserted before or after it stay outside, and edits inside it keep its blocks selected.

`BlockSelection` is a ProseMirror `Selection`, exported as prosemirror-state exports `NodeSelection`. `BlockSelection.create(doc, anchor, head?)` selects from the block starting at `anchor` to the sibling starting at `head` (up, when `head` is before `anchor`); positions that don't start sibling blocks throw a `RangeError`. Positions that may be anywhere (a peer's, a saved one) go through `BlockSelection.between($anchor, $head)`, as `TextSelection.between` takes them: it selects the blocks the two are in, siblings in their nearest shared parent that holds blocks (the paragraph both are in, two list items, a paragraph and the list after it), keeping the direction, and is null only when one position between blocks has nothing between. In JSON it is `{ type: "block", anchor, head }`, which `Selection.fromJSON` (and `EditorState.fromJSON`) reads back.

```ts
import { BlockSelection } from "@editor-components/block-selection";

view.dispatch(view.state.tr.setSelection(BlockSelection.create(view.state.doc, from, to)));
```

`isBlockSelection(selection)` tells a block selection apart, and narrows it to a `BlockSelection`, whose `blocks` lists the selected blocks and where each starts, and `anchorBlock` and `headBlock` where it started and where it grew to; `selectedBlocksOf(state)` gives them as a `BlockRange`, or null. `keepBlockSelection(command)` runs a command for selected text (a block type, a color) on the selected blocks' text and keeps them selected: it dispatches the command's own transaction, meta and effects included, with the blocks selected again. The command gets no view, since it is asked of the state with its text selected, which the view doesn't show; asked without `dispatch`, it only answers.

`@editor-components/block-selection/react` adds `useSelectedBlocks()`: the selected blocks and their count, or null.
