import { addEffects, type Effect, isEditable } from "@editor-components/core";
import type { Command, EditorState } from "prosemirror-state";
import { type AutocompleteState, closeEffect, cursor, highlightEffect, key, listEffect, startEffect, submenuEffect } from "./state";

const ui = <T>(state: EditorState, effect: Effect<T>) => addEffects(state.tr, effect).setMeta("addToHistory", false);

/** Open the list where the cursor is, asking every source: ⌃Space. Applies with `defineAutocomplete`. */
export const openCompletion: Command = (state, dispatch) => {
  if (!key.getState(state)) return false;
  dispatch?.(ui(state, startEffect.of(null)));
  return true;
};

/**
 * Type `trigger` at the cursor and open the list, as a button that opens a menu does:
 * `openCompletionWith("/")` opens the `/` menu, as typing `/` would. The trigger goes in after a
 * space where the cursor follows a word, as one undo step, and the sources answer it as they answer
 * typing it, so which menu opens is theirs to say. Applies with `defineAutocomplete`, where the
 * editor can edit.
 */
export const openCompletionWith =
  (trigger: string): Command =>
  (state, dispatch) => {
    if (!key.getState(state) || !isEditable(state)) return false;
    if (dispatch) {
      const before = state.selection.$from.nodeBefore?.text?.slice(-1);
      const text = before && !/\s/.test(before) ? ` ${trigger}` : trigger;
      dispatch(addEffects(state.tr.insertText(text), startEffect.of(null)).scrollIntoView());
    }
    return true;
  };

/** Close the list, and keep it closed while you go on typing the same word: Escape. */
export const closeCompletion: Command = (state, dispatch) => {
  if (!key.getState(state)?.open) return false;
  dispatch?.(ui(state, closeEffect.of(true)));
  return true;
};

/**
 * Move the highlight by one option, or by a page, down (1) or up (-1). By one, it wraps from the
 * last to the first, through the close option where the list has one.
 */
export function moveCompletionHighlight(dir: -1 | 1, by: "option" | "page" = "option"): Command {
  return (state, dispatch) => {
    const open = key.getState(state)?.open;
    if (!open) return false;
    const count = open.options.length + (open.closeOption ? 1 : 0);
    if (!count) return true;
    let index = open.highlighted + dir * (by === "page" ? 8 : 1);
    index = by === "page" ? Math.max(0, Math.min(count - 1, index)) : (index + count) % count;
    dispatch?.(ui(state, highlightEffect.of(index)));
    return true;
  };
}

/** Highlight the option at `index`, as the pointer does. */
export function highlightCompletion(index: number): Command {
  return (state, dispatch) => {
    const open = key.getState(state)?.open;
    if (!open || index < 0 || index >= open.options.length + (open.closeOption ? 1 : 0)) return false;
    if (index !== open.highlighted) dispatch?.(ui(state, highlightEffect.of(index)));
    return true;
  };
}

/**
 * Pick the highlighted option: Enter and Tab. The close option closes the list, as Escape does. A
 * completion whose `apply` is a function needs the view, and fails without one.
 */
export const acceptCompletion: Command = pick(null);

/** Pick the option at `index`, as a click does. */
export const acceptCompletionAt = (index: number): Command => pick(index);

function pick(index: number | null): Command {
  return (state, dispatch, view) => {
    const value = key.getState(state);
    const open = value?.open;
    if (!value || !open) return false;
    const at = index ?? open.highlighted;
    if (open.closeOption && at === open.options.length) return closeCompletion(state, dispatch, view);
    const option = open.options[at];
    const result = option && value.active[option.source]?.result;
    if (!option || !result) return false;
    const { completion } = option;
    if (completion.submenu?.length) return openCompletionSubmenu(at)(state, dispatch, view);
    const apply = completion.apply ?? completion.label;
    if (typeof apply !== "string" && !view) return false;
    if (!dispatch) return true;
    const from = result.from;
    const to = Math.max(cursor(state) ?? from, result.to ?? from);
    const tr = addEffects(state.tr, closeEffect.of(false));
    if (typeof apply === "string") dispatch(tr.insertText(apply, from, to).scrollIntoView());
    else if (view) {
      dispatch(tr.setMeta("addToHistory", false));
      apply(view, completion, from, to);
    }
    return true;
  };
}

/**
 * Show the submenu of the highlighted option, or the one at `index`, in the list's place: Enter,
 * Tab or a click on an option with a `submenu`, and → with `submenuKeys`.
 */
export function openCompletionSubmenu(index?: number): Command {
  return (state, dispatch) => {
    const open = key.getState(state)?.open;
    const at = index ?? open?.highlighted ?? -1;
    if (!open?.options[at]?.completion.submenu?.length) return false;
    dispatch?.(ui(state, submenuEffect.of(at)));
    return true;
  };
}

/** Go back from a submenu to the list it opened from, its option highlighted: ← and Escape with `submenuKeys`. */
export const closeCompletionSubmenu: Command = (state, dispatch) => {
  if (!key.getState(state)?.outer.length) return false;
  dispatch?.(ui(state, submenuEffect.of(null)));
  return true;
};

/**
 * The id of the option at `index` in `list`, in the listbox `id`: `${id}-${index}`, with the
 * indexes of the open submenus' options before it (`${id}-3-0`), so each list's options have their own.
 */
export const completionOptionId = (id: string, list: Pick<AutocompleteState, "path">, index: number) => [id, ...list.path, index].join("-");

/** Options for `setCompletionList`. */
export interface CompletionListOptions {
  /** Only while this is still the list's id: a list going away leaves one that came after it. */
  ifCurrent?: string;
  /**
   * The list moves its own highlight and picks with its own keys, as a grid does, listening for
   * them on the editor's DOM (emoji-components' `keyboardTarget`). While it is named and open, the
   * plugin leaves it ↑ ↓, Page Up and Down, Enter and Tab, and keeps them from the editor's other
   * bindings, so Enter neither sends nor splits a block. Escape and closing stay with the plugin.
   * The list sets the text's `aria-controls` and `aria-activedescendant` itself, and picks with
   * `acceptCompletionAt(index)` or a command of its own.
   */
  ownKeys?: boolean;
  /** The listbox's accessible name, its `aria-label`, for announcements to say: "Blocks, 12 results". */
  label?: string;
}

/**
 * Name the listbox on screen, for the text's `aria-controls` and `aria-activedescendant`
 * (`${id}-${index}` names each option), or null when it goes. `Autocomplete.List` does this; a
 * list of your own calls it.
 */
export const setCompletionList =
  (id: string | null, { ifCurrent, ownKeys = false, label }: CompletionListOptions = {}): Command =>
  (state, dispatch) => {
    const value = key.getState(state);
    if (!value || (ifCurrent !== undefined && value.list?.id !== ifCurrent)) return false;
    dispatch?.(ui(state, listEffect.of(id === null ? null : { id, ownKeys, label })));
    return true;
  };
