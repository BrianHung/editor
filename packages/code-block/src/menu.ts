import { type Command, type EditorState, Plugin, PluginKey } from "prosemirror-state";
import { targetCodeBlock } from "./schema";

/** Which code block's language menu is open, by position. */
const key = new PluginKey<number | null>("code-language-menu");

type Meta = { open: number } | { close: true };

/** The position of the code block whose language menu is open, if any. */
export const codeLanguageMenu = (state: EditorState): number | null => key.getState(state) ?? null;

/** Tracks the open language menu, following its block through edits; closes if the block goes. */
export const languageMenuPlugin = () =>
  new Plugin<number | null>({
    key,
    state: {
      init: () => null,
      apply(tr, open, _old, state) {
        const meta = tr.getMeta(key) as Meta | undefined;
        if (meta) return "open" in meta ? meta.open : null;
        if (open === null) return null;
        const mapped = tr.mapping.mapResult(open);
        return mapped.deleted || !state.doc.nodeAt(mapped.pos)?.type.spec.code ? null : mapped.pos;
      },
    },
  });

/** Open the language menu of the code block at `pos`, or the selection's. */
export const openCodeLanguageMenu =
  (pos?: number): Command =>
  (state, dispatch) => {
    const block = targetCodeBlock(state, pos);
    if (key.getState(state) === undefined || !block) return false;
    dispatch?.(state.tr.setMeta(key, { open: block.pos } satisfies Meta).setMeta("addToHistory", false));
    return true;
  };

/** Close the language menu. */
export const closeCodeLanguageMenu = (): Command => (state, dispatch) => {
  if (codeLanguageMenu(state) === null) return false;
  dispatch?.(state.tr.setMeta(key, { close: true } satisfies Meta).setMeta("addToHistory", false));
  return true;
};
