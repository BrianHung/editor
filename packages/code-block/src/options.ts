import { type Command, type EditorState, Plugin, PluginKey } from "prosemirror-state";
import { codeBlockAt as codeNodeAt } from "./schema";

/** The code block at `pos`, or the one the selection is in when `pos` is unset. */
function codeBlockAt(state: EditorState, pos?: number): { pos: number; wrap: boolean; caption: string | null } | null {
  if (pos === undefined) {
    const { $from } = state.selection;
    for (let depth = $from.depth; depth > 0; depth--) {
      if ($from.node(depth).type.spec.code) return codeBlockAt(state, $from.before(depth));
    }
    const node = state.selection.$from.nodeAfter;
    return node?.type.spec.code && state.selection.from + node.nodeSize === state.selection.to ? codeBlockAt(state, state.selection.from) : null;
  }
  const node = codeNodeAt(state.doc, pos);
  if (!node?.isTextblock || !("wrap" in node.attrs)) return null;
  return { pos, wrap: node.attrs.wrap as boolean, caption: node.attrs.caption as string | null };
}

/** Whether the long lines of the code block at `pos` (or the selection's) wrap or scroll. */
export const setCodeWrap =
  (wrap: boolean, pos?: number): Command =>
  (state, dispatch) => {
    const block = codeBlockAt(state, pos);
    if (!block) return false;
    dispatch?.(state.tr.setNodeAttribute(block.pos, "wrap", wrap));
    return true;
  };

/** Wrap the code block's long lines, or let them scroll again. */
export const toggleCodeWrap =
  (pos?: number): Command =>
  (state, dispatch) => {
    const block = codeBlockAt(state, pos);
    return !!block && setCodeWrap(!block.wrap, block.pos)(state, dispatch);
  };

/** Which code block's caption should take focus, by position, until its view takes it. */
const focusKey = new PluginKey<number | null>("code-caption-focus");

/** The position of the code block whose caption is waiting for focus. */
export const codeCaptionFocus = (state: EditorState): number | null => focusKey.getState(state) ?? null;

/** Tracks a caption waiting for focus through edits. The caption's view focuses it and clears it. */
export const codeCaptionFocusPlugin = () =>
  new Plugin<number | null>({
    key: focusKey,
    state: {
      init: () => null,
      apply(tr, pending) {
        const meta = tr.getMeta(focusKey) as number | null | undefined;
        if (meta !== undefined) return meta;
        if (pending === null) return null;
        const mapped = tr.mapping.mapResult(pending);
        return mapped.deleted ? null : mapped.pos;
      },
    },
  });

/** Clear the caption waiting for focus: its view has it. */
export const clearCodeCaptionFocus = (): Command => (state, dispatch) => {
  if (codeCaptionFocus(state) === null) return false;
  dispatch?.(state.tr.setMeta(focusKey, null).setMeta("addToHistory", false));
  return true;
};

/**
 * Give the code block at `pos` (or the selection's) a caption, `''` to start one, or take it away
 * with null. A new caption takes focus.
 */
export const setCodeCaption =
  (caption: string | null, pos?: number): Command =>
  (state, dispatch) => {
    const block = codeBlockAt(state, pos);
    if (!block) return false;
    if (dispatch) {
      const tr = state.tr.setNodeAttribute(block.pos, "caption", caption);
      if (block.caption === null && caption !== null) tr.setMeta(focusKey, block.pos);
      dispatch(tr);
    }
    return true;
  };

/**
 * ⌘⌥M: from code to its caption, starting one if it has none; an empty caption is taken away.
 */
export const toggleCodeCaption =
  (pos?: number): Command =>
  (state, dispatch) => {
    const block = codeBlockAt(state, pos);
    if (!block) return false;
    if (block.caption === "") return setCodeCaption(null, block.pos)(state, dispatch);
    if (block.caption === null) return setCodeCaption("", block.pos)(state, dispatch);
    dispatch?.(state.tr.setMeta(focusKey, block.pos).setMeta("addToHistory", false));
    return true;
  };
