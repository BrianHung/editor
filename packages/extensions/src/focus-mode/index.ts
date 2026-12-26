import {
  type Command,
  type Extension,
  StateEffect,
  contentAttributes,
  decorationAttributes,
  decorationAttributesOf,
  plugin,
  skipHistory,
} from "@editor-components/core";

import { type EditorState, Plugin, PluginKey } from "prosemirror-state";
import { Decoration, DecorationSet } from "prosemirror-view";

const key = new PluginKey<boolean>("focus-mode");
const setOn = StateEffect.define<boolean>({ name: "setOn" });

/** Whether focus mode is on. */
const isFocusMode = (state: EditorState): boolean => !!key.getState(state);

const focusModeAttributes = contentAttributes.of((state) => (isFocusMode(state) ? { "data-focus-mode": "" } : {}));

/** Turn focus mode on or off. */
const setFocusMode =
  (on: boolean): Command =>
  (state, dispatch) => {
    if (key.getState(state) === undefined) return false;
    dispatch?.(skipHistory(StateEffect.add(state.tr, setOn.of(on))));
    return true;
  };

/** Turn focus mode on when it is off, and off when it is on. */
const toggleFocusMode: Command = (state, dispatch) => setFocusMode(!isFocusMode(state))(state, dispatch);

/** Options for `focusMode`. */
export interface FocusModeOptions {
  /** Whether it starts on. Default false. */
  enabled?: boolean | undefined;
}

/** The top-level block the selection starts in, or a selected block itself. */
function focusedAt(state: EditorState): number {
  const { $from } = state.selection;
  return $from.depth > 0 ? $from.before(1) : $from.pos;
}

/**
 * Every top-level block but the one at `focused`, as decoration `"faded"`, and that one with
 * `data-focused`: a look styles the faded ones by name, never the editor's every child.
 */
function fadedBlocks(state: EditorState, focused: number): DecorationSet {
  const faded = decorationAttributesOf(state, "faded", { "data-faded": "" });
  const decos: Decoration[] = [];
  state.doc.forEach((node, pos) => {
    decos.push(Decoration.node(pos, pos + node.nodeSize, pos === focused ? { "data-focused": "" } : faded));
  });
  return DecorationSet.create(state.doc, decos);
}

/**
 * Focus mode: every block but the one you're writing in fades. While it's on the editor has
 * `data-focus-mode`, that block `data-focused`, and every other top-level block is decoration
 * `"faded"` (with `data-faded`): give it a look with
 * `decorationAttributes.of({ faded: { class: "opacity-30 transition-opacity" } })`.
 * Turn it on and off with `focusMode.set(on)` or `focusMode.toggle`.
 */
export function focusMode({ enabled = false }: FocusModeOptions = {}): Extension {
  // The blocks drawn last, kept while the document, the focused block and the look are.
  let drawn: { doc: EditorState["doc"]; focused: number; look: unknown; set: DecorationSet } | null = null;
  return [
    plugin.of(
      new Plugin<boolean>({
        key,
        state: {
          init: () => enabled,
          apply: (tr, on) => StateEffect.valuesOf(tr, setOn).at(-1) ?? on,
        },
        props: {
          decorations(state) {
            if (!isFocusMode(state)) return null;
            const focused = focusedAt(state);
            const look = decorationAttributes.get(state);
            if (drawn?.doc !== state.doc || drawn.focused !== focused || drawn.look !== look)
              drawn = { doc: state.doc, focused, look, set: fadedBlocks(state, focused) };
            return drawn.set;
          },
        },
      }),
    ),
    focusModeAttributes,
  ];
}

/** Whether focus mode is on. */
focusMode.isEnabled = isFocusMode;

/** Turn focus mode on or off: `focusMode.set(on)`. */
focusMode.set = setFocusMode;

/** Turn focus mode on when it is off, and off when it is on. */
focusMode.toggle = toggleFocusMode;
