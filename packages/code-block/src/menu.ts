import { addEffects, changedMapping, defineEffect, effectOf } from "@editor-components/core";
import { type Command, type EditorState, Plugin, PluginKey } from "prosemirror-state";
import { isCodeBlock, targetCodeBlock } from "./schema";

/** Which code block's language menu is open, by position. */
const key = new PluginKey<number | null>("code-language-menu");

/** Open the language menu of the code block at a position, or close it (null). */
const setMenu = defineEffect<number | null>({
  set: true,
  map: (pos, mapping) => {
    if (pos === null) return null;
    const moved = mapping.mapResult(pos, 1);
    return moved.deletedAfter ? undefined : moved.pos;
  },
});

/** The position of the code block whose language menu is open, if any. */
export const codeLanguageMenuOf = (state: EditorState): number | null => key.getState(state) ?? null;

/** Tracks the open language menu, following its block through edits; closes if the block goes. */
export const languageMenuPlugin = () =>
  new Plugin<number | null>({
    key,
    state: {
      init: () => null,
      apply(tr, open, _old, state) {
        const set = effectOf(tr, setMenu);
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
    dispatch?.(addEffects(state.tr, setMenu.of(block.pos)).setMeta("addToHistory", false));
    return true;
  };
}

/** Close the language menu. */
export const closeCodeLanguageMenu: Command = (state, dispatch) => {
  if (codeLanguageMenuOf(state) === null) return false;
  dispatch?.(addEffects(state.tr, setMenu.of(null)).setMeta("addToHistory", false));
  return true;
};
