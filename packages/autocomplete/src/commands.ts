import { addEffects, isEditable, type StateEffect } from "@editor-components/core";
import { skipHistory } from "@editor-components/core/internal";
import type { Command, EditorState } from "prosemirror-state";
import { type AutocompleteState, cursor } from "./active";
import { closeEffect, highlightEffect, key, pickedEffect, listEffect, listGoneEffect, startEffect, submenuEffect } from "./state";

const ui = <T>(state: EditorState, effect: StateEffect<T>) => skipHistory(addEffects(state.tr, effect));

/** Open the list where the cursor is, asking every source: ⌃Space. Applies with `defineAutocomplete`. */
export const openCompletion: Command = (state, dispatch) => {
  if (!key.getState(state)) return false;
  dispatch?.(ui(state, startEffect.of(null)));
  return true;
};

/**
 * Type `trigger` at the cursor and open the list, as a button that opens a menu does:
 * `openCompletionWith("/")` opens the `/` menu, as typing `/` would. The trigger goes in after a
 * space where the cursor follows a word or an inline node, as one undo step, and the sources answer it as they answer
 * typing it, so which menu opens is theirs to say. Applies with `defineAutocomplete`, where the
 * editor can edit.
 */
export const openCompletionWith =
  (trigger: string): Command =>
  (state, dispatch) => {
    if (!key.getState(state) || !isEditable(state)) return false;
    if (dispatch) {
      // An inline node before it (a mention) counts as a word, as its placeholder character does to `trigger`.
      const { $from } = state.selection;
      const before = $from.parent.textBetween(Math.max(0, $from.parentOffset - 1), $from.parentOffset, undefined, "\ufffc");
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
 * Move the highlight by one option, a row or a page, down (1) or up (-1). By one, it wraps from the
 * last to the first, through the close option where the list has one; a row is one option in a
 * list, and a grid's (`setCompletionList`'s `columns`) stops at its edges, as a page does.
 */
export function moveCompletionHighlight(dir: -1 | 1, by: "option" | "row" | "page" = "option"): Command {
  return (state, dispatch) => {
    const value = key.getState(state);
    const open = value?.open;
    if (!open) return false;
    const count = open.options.length + (open.closeOption ? 1 : 0);
    if (!count) return true;
    const columns = by === "row" ? (value.list?.columns ?? 1) : 1;
    const step = by === "page" ? 8 : columns;
    let index = open.highlighted + dir * step;
    index = step > 1 ? Math.max(0, Math.min(count - 1, index)) : (index + count) % count;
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
      dispatch(skipHistory(addEffects(tr, pickedEffect.of(true))));
      apply(view, completion, from, to);
      // An apply that dispatched nothing (it opened a dialog): the next keystroke is typing again.
      if (key.getState(view.state)?.picked) view.dispatch(skipHistory(view.state.tr));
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
  /**
   * With a null id, the list of this id goes, wherever it is: one mounted after it stays on screen,
   * and when it was the one on screen, the list mounted before it comes back.
   */
  ifCurrent?: string | undefined;
  /**
   * Whether the list takes ↑ ↓, Page Up and Down, Enter and Tab itself, listening on the editor's
   * DOM as a grid does; it then sets the text's `aria-controls` and `aria-activedescendant` and
   * picks with `acceptCompletionAt(index)`.
   */
  ownKeys?: boolean | undefined;
  /** The listbox's accessible name, its `aria-label`, for announcements to say: "Blocks, 12 results". */
  label?: string | undefined;
  /**
   * How many options a row holds, for a list laid out as a grid (emoji, 12 to a row): ↑ and ↓ then
   * move a row, ← and → an option. 1, a list, by default.
   */
  columns?: number | undefined;
}

/**
 * Name the listbox on screen, for the text's `aria-controls` and `aria-activedescendant`
 * (`${id}-${index}` names each option), or null when it goes, bringing back the one it was
 * mounted over. `Autocomplete.List` does this; a list of your own calls it.
 */
export const setCompletionList =
  (id: string | null, { ifCurrent, ownKeys = false, label, columns = 1 }: CompletionListOptions = {}): Command =>
  (state, dispatch) => {
    const value = key.getState(state);
    if (!value) return false;
    if (id !== null) dispatch?.(ui(state, listEffect.of({ id, ownKeys, label, columns })));
    else if (ifCurrent === undefined ? value.list : value.list?.id === ifCurrent || value.under.some((l) => l.id === ifCurrent))
      dispatch?.(ui(state, listGoneEffect.of(ifCurrent ?? null)));
    else return false;
    return true;
  };
