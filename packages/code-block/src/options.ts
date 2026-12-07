import { type Command, type EditorState, Plugin, PluginKey } from "prosemirror-state";
import { targetCodeBlock } from "./schema";

/** Whether the long lines of the code block at `pos` (or the selection's) wrap or scroll. */
export const setCodeWrap =
  (wrap: boolean, pos?: number): Command =>
  (state, dispatch) => {
    const block = targetCodeBlock(state, pos);
    if (!block) return false;
    dispatch?.(state.tr.setNodeAttribute(block.pos, "wrap", wrap));
    return true;
  };

/** Wrap the code block's long lines, or let them scroll again. */
export const toggleCodeWrap =
  (pos?: number): Command =>
  (state, dispatch) => {
    const block = targetCodeBlock(state, pos);
    return !!block && setCodeWrap(!block.node.attrs.wrap, block.pos)(state, dispatch);
  };

/** Which code block's caption should take focus, by position, until its view takes it. */
const focusKey = new PluginKey<number | null>("code-caption-focus");

/** The position of the code block whose caption is waiting for focus. */
export const codeCaptionFocus = (state: EditorState): number | null => focusKey.getState(state) ?? null;

/** Tracks a caption waiting for focus through edits. The caption's view focuses it and clears it. */
export const captionFocusPlugin = () =>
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
 * with null. A new caption takes focus. Typing a caption a key at a time is one undo step, as typing
 * text is.
 */
export const setCodeCaption =
  (caption: string | null, pos?: number): Command =>
  (state, dispatch) => {
    const block = targetCodeBlock(state, pos);
    if (!block) return false;
    if (dispatch) {
      // The block's markup, not an attribute step: the history joins markup steps on the same block
      // that come close together, so a caption typed a key at a time undoes as one.
      const tr = state.tr.setNodeMarkup(block.pos, null, { ...block.node.attrs, caption });
      if (block.node.attrs.caption === null && caption !== null) tr.setMeta(focusKey, block.pos);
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
    const block = targetCodeBlock(state, pos);
    if (!block) return false;
    const { caption } = block.node.attrs;
    if (caption === "") return setCodeCaption(null, block.pos)(state, dispatch);
    if (caption === null) return setCodeCaption("", block.pos)(state, dispatch);
    dispatch?.(state.tr.setMeta(focusKey, block.pos).setMeta("addToHistory", false));
    return true;
  };
