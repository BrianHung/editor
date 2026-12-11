import { addEffects, changedMapping, defineCommand, defineEffect, definePlugin, effectOf, keysOf, Priority, union } from "@editor-components/core";
import { type Command, type EditorState, Plugin, PluginKey, type SelectionBookmark } from "prosemirror-state";

/** What `bubbleMenuOf` reads. */
export interface BubbleMenuState {
  /**
   * The selection the toolbar was put away for (`dismissBubbleMenu`), until the selection changes:
   * a bookmark, mapped through every edit, another peer's too, so it stays the same text.
   */
  dismissed: SelectionBookmark | null;
}

const key = new PluginKey<BubbleMenuState>("bubble-menu");
const setState = defineEffect<BubbleMenuState>({ set: true });

/**
 * The toolbar over the selection was asked to take focus (`focusToolbar`, Alt+F10): an event, not
 * state. `useBubbleMenu` hears it and focuses the toolbar's first button; a toolbar of your own
 * listens with `useEffectListener(toolbarFocusRequested, …)`.
 */
export const toolbarFocusRequested = defineEffect<null>();

/** The bubble menu's state, or null in an editor without `defineBubbleMenu`. */
export const bubbleMenuOf = (state: EditorState): BubbleMenuState | null => key.getState(state) ?? null;

/**
 * Move focus from the text into the toolbar over the selection. Applies while something is
 * selected; the toolbar's hook takes the focus.
 */
const focusBubbleMenu: Command = (state, dispatch) => {
  if (!key.getState(state) || state.selection.empty) return false;
  dispatch?.(addEffects(state.tr, toolbarFocusRequested.of(null)).setMeta("addToHistory", false));
  return true;
};

/**
 * Put the toolbar away for the selection as it is, until it changes: for a selection the person
 * didn't make, as find leaves its match selected when it closes. Applies while something is selected.
 */
export const dismissBubbleMenu: Command = (state, dispatch) => {
  const value = key.getState(state);
  if (!value || state.selection.empty) return false;
  dispatch?.(addEffects(state.tr, setState.of({ ...value, dismissed: state.selection.getBookmark() })).setMeta("addToHistory", false));
  return true;
};

// prosemirror-keymap's own test for what `Mod` means, which it doesn't export.
const mac = typeof navigator !== "undefined" && /Mac|iP(hone|[oa]d)/.test(navigator.platform);
const MODIFIERS: Record<string, string> = { Mod: mac ? "Meta" : "Control", Cmd: "Meta", Ctrl: "Control" };

/** A key as ProseMirror names it, `Alt-F10` or `Mod-Shift-b`, as `aria-keyshortcuts` does: `Alt+F10`, `Meta+Shift+B`. */
function ariaKey(name: string) {
  const modifiers = name.split(/-(?!$)/);
  const key = modifiers.pop() ?? "";
  return [...modifiers.map((m) => MODIFIERS[m] ?? m), key.length === 1 ? key.toUpperCase() : key].join("+");
}

/**
 * Move focus from the text into the toolbar over the selection: Alt+F10, as in
 * most editors. Move it with `focusToolbar.bind(keys)`, or take it off with `focusToolbar.bind([])`.
 */
export const focusToolbar = defineCommand({ name: "focusToolbar", keys: ["Alt-F10"], priority: Priority.high, fallback: focusBubbleMenu });

/** The editable's `aria-keyshortcuts` while something is selected: the keys `focusToolbar` is bound to. */
function shortcuts(state: EditorState): Record<string, string> {
  const keys = state.selection.empty ? [] : keysOf(state, focusToolbar);
  return keys.length ? { "aria-keyshortcuts": keys.map(ariaKey).join(" ") } : {};
}

/**
 * The toolbar over the selected text, from the keyboard: Alt+F10 (`focusToolbar`) moves focus into
 * it, as the editable's `aria-keyshortcuts` says while something is selected. `useBubbleMenu` in
 * `/react` reads it.
 */
export function defineBubbleMenu() {
  return union(
    definePlugin(
      new Plugin<BubbleMenuState>({
        key,
        state: {
          init: () => ({ dismissed: null }),
          apply: (tr, value) => {
            const set = effectOf(tr, setState);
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
