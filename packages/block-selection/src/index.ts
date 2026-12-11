import {
  changedMapping,
  defineKeymap,
  definePlugin,
  deleteBackward,
  deleteForward,
  effectOf,
  enter,
  Priority,
  union,
  withPriority,
} from "@editor-components/core";
import { Plugin, type SelectionBookmark } from "prosemirror-state";
import { Decoration, DecorationSet } from "prosemirror-view";
import { announcer, defaultAnnounce } from "./announce";
import { deleteBlockSelection, editBlockSelection, extendBlockSelection, moveBlockSelection, selectAllBlocks, selectBlockAtCursor } from "./commands";
import { cursorForInput, guardInput } from "./input";
import { marquee, shiftClick } from "./marquee";
import { isBlockSelection } from "./selection";
import { key, setBefore } from "./state";

export { keepBlockSelection, selectedBlocksOf } from "./commands";
export { BlockSelection, isBlockSelection } from "./selection";

/** Options for `defineBlockSelection`. */
export interface BlockSelectionOptions {
  /**
   * Whether pressing in the margin beside or between blocks and dragging selects the blocks the box
   * crosses. Default true.
   */
  marquee?: boolean;
  /** How far beside the text a press still starts a box, in px. Default 120. */
  margin?: number;
  /**
   * Whether typing a character replaces the selected blocks with it. Default false: the key does
   * nothing, as in Notion, where Escape out of a menu selects the block and a stray key would
   * otherwise erase it.
   */
  typingReplaces?: boolean;
  /**
   * What a screen reader hears as blocks are selected, since the text's own selection is hidden:
   * "3 blocks selected" by default. False says nothing.
   */
  announce?: ((count: number) => string) | false;
}

/**
 * Blocks selected as blocks (`BlockSelection`), and the ways to select them:
 *
 * - Escape selects the block with the cursor; Enter goes back to its text.
 * - Shift-↑ and Shift-↓ grow and shrink the selection, ↑ and ↓ select the block above or below, and
 *   Shift-click selects up to a block.
 * - ⌘A, once the block's text is all selected, selects every block.
 * - Pressing in the margin and dragging selects the blocks the box crosses (`marquee`), scrolling
 *   the page while it is held near the top or bottom.
 *
 * Delete and Backspace delete the blocks, typing does nothing (`typingReplaces` makes it replace
 * them), copy and cut take them whole, and `defineBlockActions`' keys move and duplicate them. Each
 * selected block gets `data-block-selected`, which this package's `styles.css` shades with
 * `--editor-block-selection`, and a live region says how many are selected (`announce`).
 */
export function defineBlockSelection({ marquee: box = true, margin = 120, typingReplaces = false, announce = defaultAnnounce }: BlockSelectionOptions = {}) {
  return union(
    definePlugin(
      new Plugin<SelectionBookmark | null>({
        key,
        state: {
          init: () => null,
          apply: (tr, before) => {
            const set = effectOf(tr, setBefore);
            return set !== undefined ? set : before && tr.docChanged ? before.map(changedMapping(tr)) : before;
          },
        },
        props: {
          decorations(state) {
            const { selection } = state;
            if (!isBlockSelection(selection)) return null;
            return DecorationSet.create(
              state.doc,
              selection.blocks.map(({ node, pos }) => Decoration.node(pos, pos + node.nodeSize, { "data-block-selected": "" })),
            );
          },
          handleDOMEvents: { mousedown: shiftClick },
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
    withPriority(defineKeymap({ Escape: selectBlockAtCursor }), Priority.low),
  );
}
