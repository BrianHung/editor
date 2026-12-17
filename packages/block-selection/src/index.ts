import {
  defineKeymap,
  definePlugin,
  deleteBackward,
  deleteForward,
  effectValues,
  enter,
  isRemoteTransaction,
  Priority,
  union,
  withPriority,
} from "@editor-components/core";
import { changedMapping } from "@editor-components/core/internal";
import { NodeSelection, Plugin, type SelectionBookmark } from "prosemirror-state";
import { Mapping } from "prosemirror-transform";
import { Decoration, DecorationSet } from "prosemirror-view";
import { announcer, defaultAnnounce } from "./announce";
import {
  clearBlockSelection,
  deleteBlockSelection,
  editBlockSelection,
  extendBlockSelection,
  moveBlockSelection,
  selectAllBlocks,
  selectBlockAtCursor,
} from "./commands";
import { cursorForInput, guardInput } from "./input";
import { marquee, selectAcrossBlocks, shiftClick } from "./marquee";
import { isBlockSelection } from "./selection";
import { key, setBefore } from "./state";

export { keepBlockSelection } from "./commands";
export { BlockSelection, isBlockSelection } from "./selection";

/** Options for `defineBlockSelection`. */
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
   * What a screen reader hears as blocks are selected, since the text's own selection is hidden:
   * "3 blocks selected" by default. False says nothing.
   */
  announce?: ((count: number) => string) | false | undefined;
}

/**
 * Blocks selected as blocks (`BlockSelection`) by Escape, Shift-↑ and Shift-↓, ⌘A, a drag across
 * the margin and a drag or Shift-click from one block into another, which Delete deletes, copy
 * takes whole and `data-block-selected` marks, as it marks a block selected as a node.
 */
export function defineBlockSelection({ marquee: box = true, margin = 120, typingReplaces = false, announce = defaultAnnounce }: BlockSelectionOptions = {}) {
  return union(
    definePlugin(
      new Plugin<SelectionBookmark | null>({
        key,
        state: {
          init: () => null,
          apply: (tr, before) => {
            const set = effectValues(tr, setBefore).at(-1);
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
            const selected = { "data-block-selected": "" };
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
          const status = announce ? announcer(view, announce) : null;
          const input = guardInput(view, typingReplaces);
          return {
            update: (view) => status?.update(view),
            destroy() {
              drag?.destroy();
              status?.destroy();
              input();
            },
          };
        },
      }),
    ),
    withPriority(
      defineKeymap({
        ArrowUp: moveBlockSelection(-1),
        ArrowDown: moveBlockSelection(1),
        "Shift-ArrowUp": extendBlockSelection(-1),
        "Shift-ArrowDown": extendBlockSelection(1),
      }),
      Priority.high,
    ),
    withPriority(
      union(enter.handler(editBlockSelection), deleteBackward.handler(deleteBlockSelection), deleteForward.handler(deleteBlockSelection)),
      Priority.high,
    ),
    defineKeymap({ "Mod-a": selectAllBlocks }),
    // Last, so an open menu, find or an equation takes Escape first.
    withPriority(
      defineKeymap({ Escape: (state, dispatch, view) => clearBlockSelection(state, dispatch, view) || selectBlockAtCursor(state, dispatch, view) }),
      Priority.low,
    ),
  );
}
