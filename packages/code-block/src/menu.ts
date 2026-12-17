import { addEffects, effectValues, StateEffect } from "@editor-components/core";
import { changedMapping, mapPosOrNull, skipHistory } from "@editor-components/core/internal";
import { type Command, type EditorState, Plugin, PluginKey } from "prosemirror-state";
import { isCodeBlock, targetCodeBlock } from "./schema";

/** Which code block's language menu is open, by position. */
const key = new PluginKey<number | null>("code-language-menu");

/** Open the language menu of the code block at a position, or close it (null). */
const setMenu = StateEffect.define<number | null>({ map: mapPosOrNull });

/** The position of the code block whose language menu is open, if any. */
export const codeLanguageMenuOf = (state: EditorState): number | null => key.getState(state) ?? null;

/** Tracks the open language menu, following its block through edits; closes if the block goes. */
export const languageMenuPlugin = () =>
  new Plugin<number | null>({
    key,
    state: {
      init: () => null,
      apply(tr, open, _old, state) {
        const set = effectValues(tr, setMenu).at(-1);
        if (set !== undefined) return set;
        if (open === null) return null;
        const mapped = changedMapping(tr).mapResult(open);
        return mapped.deleted || !isCodeBlock(state.doc.nodeAt(mapped.pos)) ? null : mapped.pos;
      },
    },
  });

/** Open the language menu of the selection's code block. */
export const openCodeLanguageMenu: Command = openMenu();

/** Open the language menu of the code block at `pos`. */
export const openCodeLanguageMenuAt = (pos: number): Command => openMenu(pos);

function openMenu(pos?: number): Command {
  return (state, dispatch) => {
    const block = targetCodeBlock(state, pos);
    if (key.getState(state) === undefined || !block) return false;
    dispatch?.(skipHistory(addEffects(state.tr, setMenu.of(block.pos))));
    return true;
  };
}

/** Close the language menu. */
export const closeCodeLanguageMenu: Command = (state, dispatch) => {
  if (codeLanguageMenuOf(state) === null) return false;
  dispatch?.(skipHistory(addEffects(state.tr, setMenu.of(null))));
  return true;
};
