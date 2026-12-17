import { addEffects, definePlugin, effectValues, StateEffect } from "@editor-components/core";
import { skipHistory } from "@editor-components/core/internal";
import { type Command, type EditorState, Plugin, PluginKey } from "prosemirror-state";
import { Decoration, DecorationSet } from "prosemirror-view";

const key = new PluginKey<boolean>("focus-mode");
const setOn = StateEffect.define<boolean>();

/** Whether focus mode is on. */
export const isFocusMode = (state: EditorState): boolean => !!key.getState(state);

/** Turn focus mode on or off. */
export const setFocusMode =
  (on: boolean): Command =>
  (state, dispatch) => {
    if (key.getState(state) === undefined) return false;
    dispatch?.(skipHistory(addEffects(state.tr, setOn.of(on))));
    return true;
  };

/** Turn focus mode on when it is off, and off when it is on. */
export const toggleFocusMode: Command = (state, dispatch) => setFocusMode(!isFocusMode(state))(state, dispatch);

/** Options for `defineFocusMode`. */
export interface FocusModeOptions {
  /** Whether it starts on. Default false. */
  enabled?: boolean | undefined;
}

/**
 * Focus mode: every block but the one you're writing in fades. While it's on the editor has
 * `data-focus-mode` and that block `data-focused`, which `@editor-components/extensions/styles.css` uses with
 * `--editor-focus-mode-opacity`. Turn it on and off with `setFocusMode(on)` or `toggleFocusMode`.
 */
export function defineFocusMode({ enabled = false }: FocusModeOptions = {}) {
  return definePlugin(
    new Plugin<boolean>({
      key,
      state: {
        init: () => enabled,
        apply: (tr, on) => effectValues(tr, setOn).at(-1) ?? on,
      },
      props: {
        attributes: (state): Record<string, string> => (isFocusMode(state) ? { "data-focus-mode": "" } : {}),
        decorations(state) {
          if (!isFocusMode(state)) return null;
          const { $from } = state.selection;
          // The top-level block the selection starts in, or a selected block itself.
          const pos = $from.depth > 0 ? $from.before(1) : $from.pos;
          const node = state.doc.nodeAt(pos);
          return node ? DecorationSet.create(state.doc, [Decoration.node(pos, pos + node.nodeSize, { "data-focused": "" })]) : null;
        },
      },
    }),
  );
}
