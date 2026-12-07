import { addEffects, defineEffect, defineKeymap, definePlugin, effectOf, Priority, union, withPriority } from "@editor-components/core";
import { type Command, type EditorState, Plugin, PluginKey } from "prosemirror-state";

/** What `bubbleMenuState` reads. */
export interface BubbleMenuState {
  /** How many times the toolbar was asked to take focus (`focusBubbleMenu`, Alt+F10); a change asks once more. */
  focusRequests: number;
}

const key = new PluginKey<BubbleMenuState>("bubble-menu");
const setState = defineEffect<BubbleMenuState>();

/** The bubble menu's state, or null in an editor without `defineBubbleMenu`. */
export const bubbleMenuState = (state: EditorState): BubbleMenuState | null => key.getState(state) ?? null;

/**
 * Move focus from the text into the toolbar over the selection. Applies while something is
 * selected; the toolbar's hook takes the focus.
 */
export const focusBubbleMenu = (): Command => (state, dispatch) => {
  const value = key.getState(state);
  if (!value || state.selection.empty) return false;
  dispatch?.(addEffects(state.tr, setState.of({ focusRequests: value.focusRequests + 1 })).setMeta("addToHistory", false));
  return true;
};

/** Options for `defineBubbleMenu`. */
export interface BubbleMenuOptions {
  /** The key that moves focus from the text into the toolbar, as ProseMirror names it. Default `Alt-F10`, as in most editors; `null` binds none. */
  key?: string | null;
}

/**
 * The toolbar over the selected text, from the keyboard: Alt+F10 (`key`) moves focus into it
 * (`focusBubbleMenu`). `useBubbleMenu` in `/react` reads it.
 */
export function defineBubbleMenu({ key: focusKey = "Alt-F10" }: BubbleMenuOptions = {}) {
  return union(
    definePlugin(
      new Plugin<BubbleMenuState>({
        key,
        state: {
          init: () => ({ focusRequests: 0 }),
          apply: (tr, value) => effectOf(tr, setState) ?? value,
        },
      }),
    ),
    withPriority(defineKeymap(focusKey ? { [focusKey]: focusBubbleMenu() } : {}), Priority.high),
  );
}
