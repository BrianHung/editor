---
"@editor-components/block-selection": minor
---

First release. Blocks selected as blocks, to delete, move, copy or turn into something else (`defineBlockSelection`, `BlockSelection`, `isBlockSelection`, `keepBlockSelection`, `useSelectedBlocks` in `/react`). `BlockSelection` is exported as a class, as prosemirror-state exports `NodeSelection`: `BlockSelection.create(doc, anchor, head)` selects from one block to another, and its JSON, `{ type: "block", anchor, head }`, reads back through `Selection.fromJSON`. A box dragged in the margin measures the editor's text inside its padding, so in a padded editor it selects the blocks beside it, and a box only in the padding above or below them selects none. A typed character over selected blocks does nothing, as in Notion; `defineBlockSelection({ typingReplaces: true })` lets it replace them. An IME composition or Android's typing through the DOM can't erase them either: a composition starts after them (or in their place, with `typingReplaces`).

Breaking: `BlockSelection` throws a `RangeError` for positions that don't bound a run of sibling blocks (from `create`, `fromJSON` or its constructor) rather than making a selection that selects nothing whole.

Breaking: `selectBlocks`, `selectBlockAtCursor`, `extendBlockSelection`, `moveBlockSelection`, `selectAllBlocks`, `editBlockSelection` and `deleteBlockSelection` are no longer exported; the keys run them (Escape, Shift+↑↓, ↑↓, ⌘A, Enter, Delete), and `isBlockSelection` narrows a selection to read its `blocks`.

An IME over selected blocks acts only on a real composition start: a desktop IME's keydown (229 with the key `Process`), or `compositionstart`, which Safari sends first. Android's keyboards send keydown 229 for every key, so that keydown no longer moves the cursor, and Backspace there deletes the selected blocks through `beforeinput`. Both input events are heard in the capture phase, ahead of react-prosemirror's own handlers, which under `Editor.Root` deleted the selection when a composition started and took every `beforeinput` first.

`BlockSelection.between($anchor, $head)` selects the blocks two positions are in, wherever they are, as `TextSelection.between` makes a valid text selection: siblings in the nearest shared parent that holds blocks, the direction kept, null only when nothing lies between. `BlockSelection.create` still throws on positions that don't start sibling blocks, as `NodeSelection.create` does.

Breaking: `keepBlockSelection(command)` dispatches the command's own transaction, its meta and effects kept, with the blocks selected again; asked without `dispatch`, it applies nothing.

Breaking: `keepBlockSelection(command)` gives `command` the state as it is, the `BlockSelection` selected, rather than a stand-in state with the blocks' text selected. Commands that work through `selection.ranges` (prosemirror-commands' `setBlockType`, `toggleMark`, `wrapIn`, `lift`) run on it as they are; one that reads `selection.$from.parent` as a textblock no longer does.

Breaking: `BlockSelection` registers its JSON id plainly, so a bundle with two copies of the package throws, as prosemirror-state means it to. Its bookmark maps as the selection does, keeping blocks inserted at either edge outside.
The marquee and the text's box are measured in the editor's own window; an editor in a document with no window draws no marquee.

Breaking: `selectedBlocksOf` is gone: a `BlockSelection`'s own `blocks`, `from` and `to`, or `useSelectedBlocks()`, which counts the blocks the selection holds (both items of a list are two, not the list).
