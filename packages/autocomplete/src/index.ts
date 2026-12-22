import { type Extension, Facet, facetValue, plugins, Prec, union } from "@editor-components/core";
import { type AutocompleteOptions, config } from "./config";
import { completionKeys } from "./keys";
import { autocompletePlugin } from "./plugin";
import type { CompletionSource } from "./types";
import { matchLabel, matchKeyword } from "./match";
import {
  completionOptionId,
  acceptCompletion,
  acceptCompletionAt,
  closeCompletion,
  highlightCompletion,
  setCompletionList,
  openCompletion,
  openCompletionWith,
} from "./commands";

export { CompletionContext } from "./context";
export type { LabelMatch, LabelMatchRanges } from "./match";
export type { CompletionListOptions } from "./commands";
export type { AutocompleteOptions } from "./config";
export type { AutocompleteState } from "./active";
export { autocompleteOf } from "./state";
export type { Completion, CompletionResult, CompletionSection, CompletionSource, CompletionOption } from "./types";

// The plugin, which editors of one configuration may share, reading its sources and options from the state, and the
// open list's keys. Both go before any other Enter, Tab or arrow, so a source added later (a menu's
// own, with `useExtension`) still picks with Enter in a box where Enter sends.
const plugin: Extension = Prec.highest(
  union(
    plugins.of(() => autocompletePlugin((state) => ({ sources: facetValue(state, completionSource), ...facetValue(state, config) }))),
    ...Object.values(completionKeys).map((command) => command.keymap),
  ),
);

/**
 * Where completions come from: `completionSources.of(source)` adds a source and turns autocomplete
 * on, so a menu can bring its own. Sources are asked highest priority first; every answer is shown,
 * grouped by section.
 */
export const completionSource = Facet.define<CompletionSource>({ name: "completionSources", enables: plugin });

/**
 * Completions as you type, from sources that answer now or later: a `/` menu of blocks, `@` people
 * from a server, `:` emoji. While a source is answering, its last options stay up, marked pending,
 * and a stale answer is dropped. The arrows, Page Up and Down move the highlight, Enter and Tab pick
 * (an option with a `submenu` shows it in the list's place), Escape closes for the rest of the word,
 * and ⌃Space asks for completions where the cursor is: `completionKeys`, named commands to rebind.
 */
export function autocompletion({ sources = [], ...options }: AutocompleteOptions = {}): Extension {
  return union(config.of(options), plugin, ...sources.map((source) => completionSource.of(source)));
}

/**
 * The open list's keys as named commands, bound above the editor's own as CodeMirror's
 * `completionKeymap` is: `start`, `next`, `previous`, `nextPage`, `previousPage`, `pick`, `close`,
 * `openSubmenu`, `closeSubmenu`, `keepCaret`, and in a grid `nextInRow` and `previousInRow`.
 */
autocompletion.keys = completionKeys;

/**
 * How well `query` matches `label`, or null: a prefix scores highest, then the start of a later
 * word ("list" in "Bulleted list"), then anywhere, then the query's letters in order at word starts
 * ("bl" for "Bulleted list"). Case is ignored. Shorter labels win ties.
 */
autocompletion.matchLabel = matchLabel;

/**
 * How well `query` matches one of an option's keywords, or null: as `matchLabel`, but only from the
 * start of a word, so "red" finds no "unordered" (an alias the reader never sees).
 */
autocompletion.matchKeyword = matchKeyword;

/**
 * The id of the option at `index` in `list`, in the listbox `id`: `${id}-${index}`, with the
 * indexes of the open submenus' options before it (`${id}-3-0`), so each list's options have their own.
 */
autocompletion.optionId = completionOptionId;

/**
 * Pick the highlighted option: Enter and Tab. The close option closes the list, as Escape does. A
 * completion whose `apply` is a function needs the view, and fails without one.
 */
autocompletion.accept = acceptCompletion;

/** Pick the option at `index`, as a click does. */
autocompletion.acceptAt = acceptCompletionAt;

/** Close the list, and keep it closed while you go on typing the same word: Escape. */
autocompletion.close = closeCompletion;

/** Highlight the option at `index`, as the pointer does. */
autocompletion.highlight = highlightCompletion;

/**
 * Name the listbox on screen, for the text's `aria-controls` and `aria-activedescendant`
 * (`${id}-${index}` names each option), or null when it goes, bringing back the one it was
 * mounted over. `Autocomplete.List` does this; a list of your own calls it.
 */
autocompletion.setList = setCompletionList;

/** Open the list where the cursor is, asking every source: ⌃Space. Applies with `autocompletion`. */
autocompletion.open = openCompletion;

/**
 * Type `trigger` at the cursor and open the list, as a button that opens a menu does:
 * `autocompletion.openWith("/")` opens the `/` menu, as typing `/` would. The trigger goes in after a
 * space where the cursor follows a word or an inline node, as one undo step, and the sources answer it as they answer
 * typing it, so which menu opens is theirs to say. Applies with `autocompletion`, where the
 * editor can edit.
 */
autocompletion.openWith = openCompletionWith;
