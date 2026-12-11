import { defineFacet, definePlugin, type Extension, facetValue, Priority, union, withPriority } from "@editor-components/core";
import { defaultAnnouncements } from "./announce";
import { type AutocompleteOptions, autocompletePlugin } from "./state";
import type { CompletionSource } from "./types";

export type { AnnouncedList, CompletionAnnouncements } from "./announce";
export { CompletionContext } from "./context";
export { type Match, type MatchRanges, match } from "./match";
export {
  acceptCompletion,
  type AutocompleteOptions,
  type AutocompleteState,
  autocompleteOf,
  closeCompletion,
  closeCompletionSubmenu,
  type CompletionListOptions,
  completionOptionId,
  highlightCompletion,
  moveCompletionHighlight,
  openCompletion,
  type OpenCompletionOptions,
  openCompletionSubmenu,
  setCompletionList,
} from "./state";
export type { Completion, CompletionResult, CompletionSection, CompletionSource, Option } from "./types";

type Config = Required<Omit<AutocompleteOptions, "sources">>;

// The plugin, made once per editor schema, reading its sources and options from the state. An open
// list takes its keys before any other Enter, Tab or arrow, so a source added later (a menu's own,
// with `useExtension`) still picks with Enter in a box where Enter sends.
const plugin: Extension = withPriority(
  definePlugin(() => autocompletePlugin((state) => ({ sources: facetValue(state, completionSources), ...facetValue(state, config) }))),
  Priority.highest,
);

/**
 * Where completions come from: `completionSources.of(source)` adds a source and turns autocomplete
 * on, so a menu can bring its own. Sources are asked highest priority first; every answer is shown,
 * grouped by section.
 */
export const completionSources = defineFacet<CompletionSource>({ name: "completionSources", enables: plugin });

/** The options besides the sources; of several, the highest priority that sets an option wins. */
const config = defineFacet<Omit<AutocompleteOptions, "sources">, Config>({
  name: "autocompleteConfig",
  combine: (inputs) => ({
    activateOnTyping: inputs.find((c) => c.activateOnTyping !== undefined)?.activateOnTyping ?? true,
    closeOnBlur: inputs.find((c) => c.closeOnBlur !== undefined)?.closeOnBlur ?? true,
    submenuKeys: inputs.find((c) => c.submenuKeys !== undefined)?.submenuKeys ?? false,
    announce: inputs.find((c) => c.announce !== undefined)?.announce ?? defaultAnnouncements,
  }),
  enables: plugin,
});

/**
 * Completions as you type, from sources that answer now or later: a `/` menu of blocks, `@` people
 * from a server, `:` emoji. While a source is answering, its last options stay up, marked pending,
 * and a stale answer is dropped. The arrows, Page Up and Down move the highlight, Enter and Tab pick
 * (an option with a `submenu` shows it in the list's place), Escape closes for the rest of the word,
 * and ⌃Space asks for completions where the cursor is.
 */
export function defineAutocomplete({ sources = [], ...options }: AutocompleteOptions = {}): Extension {
  return union(config.of(options), ...sources.map((source) => completionSources.of(source)));
}
