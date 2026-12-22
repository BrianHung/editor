import { Command, Effect, plugins, Prec, union } from "@editor-components/core";
import { ariaKeyShortcuts, changedMapping, skipHistory } from "@editor-components/core/internal";

import { type EditorState, Plugin, PluginKey, type SelectionBookmark } from "prosemirror-state";

/** What `bubbleMenuOf` reads. */
export interface BubbleMenuState {
  /**
   * The selection the toolbar was put away for (`bubbleMenu.close`), until the selection changes:
   * a bookmark, mapped through every edit, another peer's too, so it stays the same text.
   */
  dismissed: SelectionBookmark | null;
}

const key = new PluginKey<BubbleMenuState>("bubble-menu");
const setState = Effect.define<BubbleMenuState>({ name: "setState" });

const toolbarFocusRequested = Effect.define<null>({ name: "toolbarFocusRequested" });

/** The bubble menu's state, or null in an editor without `bubbleMenu`. */
export const bubbleMenuOf = (state: EditorState): BubbleMenuState | null => key.getState(state) ?? null;

/**
 * Move focus from the text into the toolbar over the selection. Applies while something is
 * selected; the toolbar's hook takes the focus.
 */
const focusBubbleMenu: Command = (state, dispatch) => {
  if (!key.getState(state) || state.selection.empty) return false;
  dispatch?.(skipHistory(Effect.add(state.tr, toolbarFocusRequested.of(null))));
  return true;
};

const closeBubbleMenu: Command = (state, dispatch) => {
  const value = key.getState(state);
  if (!value || state.selection.empty) return false;
  dispatch?.(skipHistory(Effect.add(state.tr, setState.of({ ...value, dismissed: state.selection.getBookmark() }))));
  return true;
};

const focusToolbar = Command.define({ name: "focusToolbar", keys: ["Alt-F10"], prec: Prec.high, fallback: focusBubbleMenu });

/** The editable's `aria-keyshortcuts` while something is selected: the keys `bubbleMenu.focus` is bound to. */
function shortcuts(state: EditorState): Record<string, string> {
  const keys = state.selection.empty ? [] : Command.keysOf(state, focusToolbar);
  return keys.length ? { "aria-keyshortcuts": ariaKeyShortcuts(keys) } : {};
}

/**
 * The toolbar over the selected text, from the keyboard: Alt+F10 (`bubbleMenu.focus`) moves focus into
 * it, as the editable's `aria-keyshortcuts` says while something is selected. `useBubbleMenu` in
 * `/react` reads it.
 */
export function bubbleMenu() {
  return union(
    plugins.of(
      new Plugin<BubbleMenuState>({
        key,
        state: {
          init: () => ({ dismissed: null }),
          apply: (tr, value) => {
            const set = Effect.valuesOf(tr, setState).at(-1);
            if (set) return set;
            if (!value.dismissed) return value;
            const dismissed = tr.docChanged ? value.dismissed.map(changedMapping(tr)) : value.dismissed;
            return dismissed.resolve(tr.doc).eq(tr.selection)
              ? dismissed === value.dismissed
                ? value
                : { ...value, dismissed }
              : { ...value, dismissed: null };
          },
        },
        props: { attributes: shortcuts },
      }),
    ),
    focusToolbar.keymap,
  );
}

/**
 * Put the toolbar away for the selection as it is, until it changes: for a selection the person
 * didn't make, as find leaves its match selected when it closes. Applies while something is selected.
 */
bubbleMenu.close = closeBubbleMenu;

/**
 * Move focus from the text into the toolbar over the selection: Alt+F10, as in
 * most editors. Move it with `bubbleMenu.focus.keys(keys)`, or take it off with `bubbleMenu.focus.keys([])`.
 */
bubbleMenu.focus = focusToolbar;

/**
 * The toolbar over the selection was asked to take focus (`bubbleMenu.focus`, Alt+F10): an event, not
 * state. `useBubbleMenu` hears it and focuses the toolbar's first button; a toolbar of your own
 * listens with `useEffectListener(bubbleMenu.focusRequested, …)`.
 */
bubbleMenu.focusRequested = toolbarFocusRequested;
