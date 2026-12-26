import {
  Command,
  deleteBackward,
  deleteForward,
  StateEffect,
  enter,
  plugin,
  Prec,
  changedMapping,
  decorationAttributesOf,
  type Extension,
} from "@editor-components/core";
import { isRemoteTransaction } from "@editor-components/core/binding";

import { NodeSelection, Plugin, type SelectionBookmark } from "prosemirror-state";
import { Mapping } from "prosemirror-transform";
import { Decoration, DecorationSet } from "prosemirror-view";
import { announceCount, isBlockSelection, key, setBefore } from "./selection";
import {
  clearBlockSelection,
  deleteBlockSelection,
  editBlockSelection,
  extendBlockSelection,
  moveBlockSelection,
  selectAllBlocks,
  selectBlockAtCursor,
  cursorForInput,
  guardInput,
} from "./commands";
import { marquee, selectAcrossBlocks, shiftClick } from "./marquee";

export { keepBlockSelection } from "./commands";
export { BlockSelection, isBlockSelection, type SelectedBlocks, selectedBlocksOf } from "./selection";

const moveUp = Command.define({ name: "moveBlockSelectionUp", keys: ["ArrowUp"], prec: Prec.high, fallback: moveBlockSelection(-1) });
const moveDown = Command.define({ name: "moveBlockSelectionDown", keys: ["ArrowDown"], prec: Prec.high, fallback: moveBlockSelection(1) });
const extendUp = Command.define({ name: "extendBlockSelectionUp", keys: ["Shift-ArrowUp"], prec: Prec.high, fallback: extendBlockSelection(-1) });
const extendDown = Command.define({ name: "extendBlockSelectionDown", keys: ["Shift-ArrowDown"], prec: Prec.high, fallback: extendBlockSelection(1) });
const selectAll = Command.define({ name: "selectAllBlocks", keys: ["Mod-a"], prec: Prec.default, fallback: selectAllBlocks });
// Low, so an open menu, find or an equation takes Escape first.
const toggle = Command.define({
  name: "toggleBlockSelection",
  keys: ["Escape"],
  prec: Prec.low,
  fallback: (state, dispatch, view) => clearBlockSelection(state, dispatch, view) || selectBlockAtCursor(state, dispatch, view),
});

/** Options for `blockSelection`. */
export interface BlockSelectionOptions {
  /**
   * Whether pressing in the margin beside or between blocks and dragging selects the blocks the box
   * crosses. Default true.
   */
  marquee?: boolean | undefined;
  /** How far beside the text a press still starts a box, in px. Default 120. */
  margin?: number | undefined;
  /**
   * Whether typing a character replaces the selected blocks with it. Default false: the key does
   * nothing, since Escape out of a menu selects the block and a stray key would otherwise erase it.
   */
  typingReplaces?: boolean | undefined;
  /**
   * Whether a screen reader hears how many blocks are selected, since the text's own selection is
   * hidden: "3 blocks selected", in the words of the editor's `phrases`. Default true.
   */
  announce?: boolean | undefined;
}

/**
 * Blocks selected as blocks (`BlockSelection`) by Escape, Shift-↑ and Shift-↓, ⌘A, a drag across
 * the margin and a drag or Shift-click from one block into another, which Delete deletes, copy
 * takes whole and `data-block-selected` marks, as it marks a block selected as a node.
 */
export function blockSelection({ marquee: box = true, margin = 120, typingReplaces = false, announce = true }: BlockSelectionOptions = {}): Extension {
  return [
    plugin.of(
      new Plugin<SelectionBookmark | null>({
        key,
        state: {
          init: () => null,
          apply: (tr, before) => {
            const set = StateEffect.valuesOf(tr, setBefore).at(-1);
            return set !== undefined ? set : before && tr.docChanged ? before.map(changedMapping(tr)) : before;
          },
        },
        // A peer's binding (y-prosemirror) puts back the selection it knows how to after a remote
        // change, a text selection over the blocks: they stay selected as blocks, mapped through it.
        appendTransaction(trs, before, after) {
          if (!isBlockSelection(before.selection) || isBlockSelection(after.selection)) return null;
          if (!trs.some((tr) => tr.docChanged && isRemoteTransaction(tr, before))) return null;
          const mapping = new Mapping();
          for (const tr of trs) mapping.appendMapping(changedMapping(tr));
          const mapped = before.selection.map(after.doc, mapping);
          return isBlockSelection(mapped) ? after.tr.setSelection(mapped) : null;
        },
        props: {
          decorations(state) {
            const { selection } = state;
            const selected = decorationAttributesOf(state, "block-selected", { "data-block-selected": "" });
            // A block of text selected as a node, as the block handle selects one for its menu, shows as selected blocks do.
            if (selection instanceof NodeSelection && selection.node.isBlock && !selection.node.isAtom) {
              return DecorationSet.create(state.doc, [Decoration.node(selection.from, selection.to, selected)]);
            }
            if (!isBlockSelection(selection)) return null;
            return DecorationSet.create(
              state.doc,
              selection.blocks.map(({ node, pos }) => Decoration.node(pos, pos + node.nodeSize, selected)),
            );
          },
          handleDOMEvents: {
            mousedown(view, event) {
              if (shiftClick(view, event)) return true;
              selectAcrossBlocks(view, event);
              return false;
            },
          },
          // A desktop IME's keydown, which comes before its composition: the cursor goes where the text
          // can go. Only that one: Android's keyboards send keyCode 229 for every key, Backspace too,
          // with the key "Unidentified", and what that key does is for `beforeinput` to say.
          handleKeyDown(view, event) {
            if (event.keyCode === 229 && event.key === "Process") cursorForInput(view, typingReplaces);
            return false;
          },
          // A key typed over selected blocks is handled by doing nothing, so it can't erase them.
          handleTextInput: (view) => !typingReplaces && isBlockSelection(view.state.selection),
        },
        view(view) {
          const drag = box ? marquee(view, margin) : null;
          const input = guardInput(view, typingReplaces);
          return {
            destroy() {
              drag?.destroy();
              input();
            },
          };
        },
      }),
    ),
    [moveUp.keyBinding, moveDown.keyBinding, extendUp.keyBinding, extendDown.keyBinding],
    Prec.high([enter.handler.of(editBlockSelection), deleteBackward.handler.of(deleteBlockSelection), deleteForward.handler.of(deleteBlockSelection)]),
    selectAll.keyBinding,
    announce ? announceCount : [],
    toggle.keyBinding,
  ];
}

/** Select the block above the selected blocks (↑). Move it with `blockSelection.moveUp.keys(keys)`. */
blockSelection.moveUp = moveUp;

/** Select the block below the selected blocks (↓). */
blockSelection.moveDown = moveDown;

/** Grow or shrink the selected blocks upward (⇧↑). */
blockSelection.extendUp = extendUp;

/** Grow or shrink the selected blocks downward (⇧↓). */
blockSelection.extendDown = extendDown;

/** Select every block (⌘A), once the block's text is all selected. */
blockSelection.selectAll = selectAll;

/** Select the block with the cursor, or the blocks the selection is in, or put the cursor back when blocks are selected (Escape). */
blockSelection.toggle = toggle;
