import { defineFacet, definePlugin, type Extension, facetValue, Priority, union, withPriority } from "@editor-components/core";
import { type AutocompleteOptions, config } from "./config";
import { completionKeys } from "./keys";
import { autocompletePlugin } from "./plugin";
import type { CompletionSource } from "./types";

export type { AnnouncedList, CompletionAnnouncements } from "./announce";
export { CompletionContext } from "./context";
export { type LabelMatch, type LabelMatchRanges, matchKeyword, matchLabel } from "./match";
export {
  acceptCompletion,
  acceptCompletionAt,
  closeCompletion,
  type CompletionListOptions,
  completionOptionId,
  highlightCompletion,
  openCompletion,
  openCompletionWith,
  setCompletionList,
} from "./commands";
export type { AutocompleteOptions } from "./config";
export { completionKeys } from "./keys";
export type { AutocompleteState } from "./active";
export { autocompleteOf } from "./state";
export type { Completion, CompletionResult, CompletionSection, CompletionSource, CompletionOption } from "./types";

// The plugin, which editors of one configuration may share, reading its sources and options from the state, and the
// open list's keys. Both go before any other Enter, Tab or arrow, so a source added later (a menu's
// own, with `useExtension`) still picks with Enter in a box where Enter sends.
const plugin: Extension<never, never> = withPriority(
  union(
    definePlugin(() => autocompletePlugin((state) => ({ sources: facetValue(state, completionSources), ...facetValue(state, config) }))),
    ...Object.values(completionKeys).map((command) => command.keymap),
  ),
  Priority.highest,
);

/**
 * Where completions come from: `completionSources.of(source)` adds a source and turns autocomplete
 * on, so a menu can bring its own. Sources are asked highest priority first; every answer is shown,
 * grouped by section.
 */
export const completionSources = defineFacet<CompletionSource>({ name: "completionSources", enables: plugin });

/**
 * Completions as you type, from sources that answer now or later: a `/` menu of blocks, `@` people
 * from a server, `:` emoji. While a source is answering, its last options stay up, marked pending,
 * and a stale answer is dropped. The arrows, Page Up and Down move the highlight, Enter and Tab pick
 * (an option with a `submenu` shows it in the list's place), Escape closes for the rest of the word,
 * and ⌃Space asks for completions where the cursor is: `completionKeys`, named commands to rebind.
 */
export function defineAutocomplete({ sources = [], ...options }: AutocompleteOptions = {}): Extension<never, never> {
  return union(config.of(options), plugin, ...sources.map((source) => completionSources.of(source)));
}
