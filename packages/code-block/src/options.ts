import { addEffects, defineEffect, effectOf } from "@editor-components/core";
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
/** Mark the caption of the code block at a position as waiting for focus, or none (null). */
const setCaptionFocus = defineEffect<number | null>();

/** The position of the code block whose caption is waiting for focus. */
export const codeCaptionFocusOf = (state: EditorState): number | null => focusKey.getState(state) ?? null;

/** Tracks a caption waiting for focus through edits. The caption's view focuses it and clears it. */
export const captionFocusPlugin = () =>
  new Plugin<number | null>({
    key: focusKey,
    state: {
      init: () => null,
      apply(tr, pending) {
        const set = effectOf(tr, setCaptionFocus);
        if (set !== undefined) return set;
        if (pending === null) return null;
        const mapped = tr.mapping.mapResult(pending);
        return mapped.deleted ? null : mapped.pos;
      },
    },
  });

/** Clear the caption waiting for focus: its view has it. */
export const clearCodeCaptionFocus = (): Command => (state, dispatch) => {
  if (codeCaptionFocusOf(state) === null) return false;
  dispatch?.(addEffects(state.tr, setCaptionFocus.of(null)).setMeta("addToHistory", false));
  return true;
};

/**
 * Give the code block at `pos` (or the selection's) a caption, `''` to start one, or take it away
 * with null. A new caption takes focus.
 */
export const setCodeCaption =
  (caption: string | null, pos?: number): Command =>
  (state, dispatch) => {
    const block = targetCodeBlock(state, pos);
    if (!block) return false;
    if (dispatch) {
      const tr = state.tr.setNodeAttribute(block.pos, "caption", caption);
      if (block.node.attrs.caption === null && caption !== null) addEffects(tr, setCaptionFocus.of(block.pos));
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
    dispatch?.(addEffects(state.tr, setCaptionFocus.of(block.pos)).setMeta("addToHistory", false));
    return true;
  };
