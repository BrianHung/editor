import { type Command, Effect, plugins } from "@editor-components/core";
import { skipHistory } from "@editor-components/core/internal";

import { type EditorState, Plugin, PluginKey } from "prosemirror-state";
import { Decoration, DecorationSet } from "prosemirror-view";

const key = new PluginKey<boolean>("focus-mode");
const setOn = Effect.define<boolean>({ name: "setOn" });

/** Whether focus mode is on. */
const isFocusMode = (state: EditorState): boolean => !!key.getState(state);

/** Turn focus mode on or off. */
const setFocusMode =
  (on: boolean): Command =>
  (state, dispatch) => {
    if (key.getState(state) === undefined) return false;
    dispatch?.(skipHistory(Effect.add(state.tr, setOn.of(on))));
    return true;
  };

/** Turn focus mode on when it is off, and off when it is on. */
const toggleFocusMode: Command = (state, dispatch) => setFocusMode(!isFocusMode(state))(state, dispatch);

/** Options for `focusMode`. */
export interface FocusModeOptions {
  /** Whether it starts on. Default false. */
  enabled?: boolean | undefined;
}

/**
 * Focus mode: every block but the one you're writing in fades. While it's on the editor has
 * `data-focus-mode` and that block `data-focused`, which `@editor-components/extensions/styles.css` uses with
 * `--editor-focus-mode-opacity`. Turn it on and off with `focusMode.set(on)` or `focusMode.toggle`.
 */
export function focusMode({ enabled = false }: FocusModeOptions = {}) {
  return plugins.of(
    new Plugin<boolean>({
      key,
      state: {
        init: () => enabled,
        apply: (tr, on) => Effect.valuesOf(tr, setOn).at(-1) ?? on,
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

/** Whether focus mode is on. */
focusMode.isEnabled = isFocusMode;

/** Turn focus mode on or off: `focusMode.set(on)`. */
focusMode.set = setFocusMode;

/** Turn focus mode on when it is off, and off when it is on. */
focusMode.toggle = toggleFocusMode;
