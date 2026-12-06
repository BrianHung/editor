import { defineFacet, definePlugin, type Extension, facetValue, Priority, union, withPriority } from "@editor-components/core";
import { type AutocompleteOptions, autocompletePlugin } from "./state";
import type { CompletionSource } from "./types";

export { CompletionContext } from "./context";
export { type Match, type MatchRanges, match } from "./match";
export {
  acceptCompletion,
  type AutocompleteOptions,
  autocomplete,
  autocompletePlugin,
  closeCompletion,
  completionId,
  completionStatus,
  currentCompletions,
  moveCompletionSelection,
  type Open,
  openCompletion,
  selectedCompletion,
  setSelectedCompletion,
  startCompletion,
} from "./state";
export type { Completion, CompletionResult, CompletionSection, CompletionSource, Option } from "./types";

/** The options besides the sources. */
export type AutocompleteConfig = Omit<AutocompleteOptions, "sources">;

// The plugin, made once per editor schema, reading its sources and options from the state. An open
// list takes its keys before any other Enter, Tab or arrow, so a source added later (a menu's own,
// with `useExtension`) still picks with Enter in a box where Enter sends.
const plugin: Extension = withPriority(
  definePlugin(() => autocompletePlugin((state) => ({ sources: facetValue(state, completionSources), ...facetValue(state, autocompleteConfig) }))),
  Priority.highest,
);

/**
 * Where completions come from: `completionSources.of(source)` adds a source and turns autocomplete
 * on. Sources are asked highest priority first; every answer is shown, grouped by section.
 */
// biome-ignore lint/suspicious/noExplicitAny: each source has its own completion type.
export const completionSources = defineFacet<CompletionSource<any>>({ name: "completionSources", enables: plugin });

/** Autocomplete's options; of several, the highest priority that sets an option wins. Turns autocomplete on. */
export const autocompleteConfig = defineFacet<AutocompleteConfig, Required<AutocompleteConfig>>({
  name: "autocompleteConfig",
  combine: (inputs) => ({
    activateOnTyping: inputs.find((c) => c.activateOnTyping !== undefined)?.activateOnTyping ?? true,
    closeOnBlur: inputs.find((c) => c.closeOnBlur !== undefined)?.closeOnBlur ?? true,
  }),
  enables: plugin,
});

/**
 * Completions as you type, from sources that answer now or later: a `/` menu of blocks, `@` people
 * from a server, `:` emoji. While a source is answering, its last options stay up, marked pending,
 * and a stale answer is dropped. The arrows, Page Up and Down move the highlight, Enter and Tab pick,
 * Escape closes for the rest of the word, and ⌃Space asks for completions where the cursor is.
 * The same as `completionSources.of` for each source and `autocompleteConfig.of` for the options.
 */
export function defineAutocomplete({ sources, ...config }: AutocompleteOptions): Extension {
  return union(autocompleteConfig.of(config), ...sources.map((source) => completionSources.of(source)));
}
