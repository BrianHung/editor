import { definePlugin, type Extension, Priority, withPriority } from "@editor-components/core";
import { type AutocompleteOptions, autocomplete } from "./state";

export { CompletionContext } from "./context";
export { type Match, type MatchRanges, match } from "./match";
export {
  acceptCompletion,
  type AutocompleteOptions,
  autocomplete,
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

/**
 * Completions as you type, from sources that answer now or later: a `/` menu of blocks, `@` people
 * from a server, `:` emoji. While a source is answering, its last options stay up, marked pending,
 * and a stale answer is dropped. The arrows, Page Up and Down move the highlight, Enter and Tab pick,
 * Escape closes for the rest of the word, and ⌃Space asks for completions where the cursor is.
 */
export function defineAutocomplete(options: AutocompleteOptions): Extension {
  return withPriority(definePlugin(autocomplete(options)), Priority.high);
}
