import { addEffects, defineEffect, defineKeymap, definePlugin, effectOf, Priority, union, withPriority } from "@editor-components/core";
import { type Command, type EditorState, Plugin, PluginKey, type Selection } from "prosemirror-state";

/** What `bubbleMenuOf` reads. */
export interface BubbleMenuState {
  /** How many times the toolbar was asked to take focus (`focusBubbleMenu`, Alt+F10); a change asks once more. */
  focusRequests: number;
  /** The selection the toolbar was put away for (`dismissBubbleMenu`), until the selection changes. */
  dismissed: Selection | null;
}

const key = new PluginKey<BubbleMenuState>("bubble-menu");
const setState = defineEffect<BubbleMenuState>();

/** The bubble menu's state, or null in an editor without `defineBubbleMenu`. */
export const bubbleMenuOf = (state: EditorState): BubbleMenuState | null => key.getState(state) ?? null;

/**
 * Move focus from the text into the toolbar over the selection. Applies while something is
 * selected; the toolbar's hook takes the focus.
 */
export const focusBubbleMenu = (): Command => (state, dispatch) => {
  const value = key.getState(state);
  if (!value || state.selection.empty) return false;
  dispatch?.(addEffects(state.tr, setState.of({ ...value, focusRequests: value.focusRequests + 1 })).setMeta("addToHistory", false));
  return true;
};

/**
 * Put the toolbar away for the selection as it is, until it changes: for a selection the person
 * didn't make, as find leaves its match selected when it closes. Applies while something is selected.
 */
export const dismissBubbleMenu = (): Command => (state, dispatch) => {
  const value = key.getState(state);
  if (!value || state.selection.empty) return false;
  dispatch?.(addEffects(state.tr, setState.of({ ...value, dismissed: state.selection })).setMeta("addToHistory", false));
  return true;
};

const mac = typeof navigator !== "undefined" && /Mac|iP(hone|[oa]d)/.test(navigator.platform);
const MODIFIERS: Record<string, string> = { Mod: mac ? "Meta" : "Control", Cmd: "Meta", Ctrl: "Control" };

/** A key as ProseMirror names it, `Alt-F10` or `Mod-Shift-b`, as `aria-keyshortcuts` does: `Alt+F10`, `Meta+Shift+B`. */
function ariaKey(name: string) {
  const modifiers = name.split(/-(?!$)/);
  const key = modifiers.pop() ?? "";
  return [...modifiers.map((m) => MODIFIERS[m] ?? m), key.length === 1 ? key.toUpperCase() : key].join("+");
}

/** Options for `defineBubbleMenu`. */
export interface BubbleMenuOptions {
  /** The key that moves focus from the text into the toolbar, as ProseMirror names it. Default `Alt-F10`, as in most editors; `null` binds none. */
  key?: string | null;
}

/**
 * The toolbar over the selected text, from the keyboard: Alt+F10 (`key`) moves focus into it
 * (`focusBubbleMenu`), as the editable's `aria-keyshortcuts` says while something is selected.
 * `useBubbleMenu` in `/react` reads it.
 */
export function defineBubbleMenu({ key: focusKey = "Alt-F10" }: BubbleMenuOptions = {}) {
  const shortcut = focusKey ? { "aria-keyshortcuts": ariaKey(focusKey) } : null;
  return union(
    definePlugin(
      new Plugin<BubbleMenuState>({
        key,
        state: {
          init: () => ({ focusRequests: 0, dismissed: null }),
          apply: (tr, value) => {
            const next = effectOf(tr, setState) ?? value;
            return next.dismissed && !tr.selection.eq(next.dismissed) ? { ...next, dismissed: null } : next;
          },
        },
        props: { attributes: (state) => (shortcut && !state.selection.empty ? shortcut : {}) },
      }),
    ),
    withPriority(defineKeymap(focusKey ? { [focusKey]: focusBubbleMenu() } : {}), Priority.high),
  );
}
