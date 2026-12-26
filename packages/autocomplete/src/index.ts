import { type Extension, Facet, plugin, Prec } from "@editor-components/core";
import { ownUndoEvent } from "@editor-components/core/binding";
import { type AutocompletionOptions, autocompleteConfig, autocompleteListener, isPick, queryOf } from "./state";
import {
  completionKeys,
  completionKeyHandlers,
  announceList,
  autocompletePlugin,
  completionAttributes,
  completionOptionId,
  acceptCompletionAt,
  highlightCompletion,
  setCompletionList,
  openCompletionWith,
} from "./view";
import type { CompletionSource } from "./completion";
import { matchLabel, matchKeyword } from "./list";

export { CompletionContext } from "./completion";
export type { LabelMatch, LabelMatchRanges } from "./list";
export type { CompletionListOptions } from "./view";
export type { AutocompletionListeners, AutocompletionOptions } from "./state";
export type { CompletionState } from "./state";
export { autocompletionOf } from "./state";
export type { Completion, CompletionResult, CompletionSection, CompletionSource, CompletionOption } from "./completion";

// The plugin, which editors of one configuration may share, reading its sources and options from the state, and the
// open list's keys. Both go before any other Enter, Tab or arrow, so a source added later (a menu's
// own, with `useExtension`) still picks with Enter in a box where Enter sends.
const completing: Extension = Prec.highest([
  plugin.compute([], () => autocompletePlugin((state) => ({ sources: completionSource.get(state), ...autocompleteConfig.get(state) }))),
  ...Object.values(completionKeys).map((command) => command.keyBinding),
  completionKeyHandlers,
  announceList,
  completionAttributes,
  // A picked option undoes on its own: the words typed after a mention undo without it.
  ownUndoEvent.of(isPick),
]);

/**
 * Where completions come from: `completionSources.of(source)` adds a source and turns autocomplete
 * on, so a menu can bring its own. Sources are asked highest priority first; every answer is shown,
 * grouped by section.
 */
export const completionSource = Facet.define<CompletionSource>({ name: "completionSource", enables: completing });

/**
 * Completions as you type, from sources that answer now or later: a `/` menu of blocks, `@` people
 * from a server, `:` emoji. While a source is answering, its last options stay up, marked pending,
 * and a stale answer is dropped. The arrows, Page Up and Down move the highlight, Enter and Tab pick
 * (an option with a `submenu` shows it in the list's place), Escape closes for the rest of the word,
 * and ⌃Space asks for completions where the cursor is: each a named command among its members
 * (`autocompletion.accept.keys(["Tab"])`).
 */
export function autocompletion({ sources = [], onOpenChange, onQueryChange, onHighlightChange, ...options }: AutocompletionOptions = {}): Extension {
  return [
    autocompleteConfig.of(options),
    completing,
    ...sources.map((source) => completionSource.of(source)),
    autocompleteListener({ onOpenChange, onQueryChange, onHighlightChange }),
  ];
}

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
 * Pick the highlighted option: Enter and Tab, a named command. The close option closes the list, as
 * Escape does. A completion whose `apply` is a function needs the view, and fails without one.
 */
autocompletion.accept = completionKeys.accept;

/** Pick the option at `index`, as a click does; `source` says why. */
autocompletion.acceptAt = acceptCompletionAt;

/** Close the list, and keep it closed while you go on typing the same word: Escape, a named command. */
autocompletion.close = completionKeys.close;

/** Highlight the option at `index`, as the pointer does; `source` says why (`{ reason: "pointer", event }`). */
autocompletion.highlight = highlightCompletion;

/** What has been typed after the open list's trigger: `ad` in `@ad`; empty while it is closed. */
autocompletion.queryOf = queryOf;

/**
 * Listeners for the list's changes, as `autocompletion({ onOpenChange, … })` gives them, for a part
 * to add while it is mounted: `useExtension(autocompletion.listener({ onOpenChange }))`.
 */
autocompletion.listener = autocompleteListener;

/**
 * Name the listbox on screen, for the text's `aria-controls` and `aria-activedescendant`
 * (`${id}-${index}` names each option), or null when it goes, bringing back the one it was
 * mounted over. `Autocomplete.List` does this; a list of your own calls it.
 */
autocompletion.setList = setCompletionList;

/** Open the list where the cursor is, asking every source: ⌃Space, a named command. Applies with `autocompletion`. */
autocompletion.open = completionKeys.open;

/** Highlight the next option: ↓, a named command. */
autocompletion.next = completionKeys.next;

/** Highlight the previous option: ↑, a named command. */
autocompletion.previous = completionKeys.previous;

/** Highlight the option a page further down: Page Down, a named command. */
autocompletion.nextPage = completionKeys.nextPage;

/** Highlight the option a page further up: Page Up, a named command. */
autocompletion.previousPage = completionKeys.previousPage;

/**
 * ←: in a grid, the option on that side; with `submenuKeys`, out of a submenu toward the line's start
 * or into one toward its end, as the text's direction says. A named command.
 */
autocompletion.left = completionKeys.left;

/** →: as `left`, the other way. A named command. */
autocompletion.right = completionKeys.right;

/** Home and End over a list with a close option: kept in the list rather than moving the caret. A named command. */
autocompletion.keepCaret = completionKeys.keepCaret;

/**
 * Type `trigger` at the cursor and open the list, as a button that opens a menu does:
 * `autocompletion.openWith("/")` opens the `/` menu, as typing `/` would. The trigger goes in after a
 * space where the cursor follows a word or an inline node, as one undo step, and the sources answer it as they answer
 * typing it, so which menu opens is theirs to say. Applies with `autocompletion`, where the
 * editor can edit.
 */
autocompletion.openWith = openCompletionWith;
