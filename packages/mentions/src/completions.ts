import type { Completion, CompletionContext, CompletionResult, CompletionSource } from "@editor-components/autocomplete";
import { insertMention } from "./commands";
import type { MentionAttrs } from "./schema";

/** A mention as `@editor-components/autocomplete` offers it: its label, and what it inserts. */
export interface MentionCompletion extends Completion {
  mention: MentionAttrs;
}

/** Options for `mentionCompletions`. */
export interface MentionCompletionsOptions {
  /** What's found for a query, best first, now or later: people, pages, issues. */
  search: (query: string, context: CompletionContext) => readonly MentionAttrs[] | Promise<readonly MentionAttrs[]>;
  /** The characters that start a query. Default `"@"`. */
  trigger?: string;
  /** Whether a query can hold single spaces, as a full name does. Default true. */
  spaced?: boolean;
}

/**
 * A completion source for `@editor-components/autocomplete`: after `trigger`, what `search` finds
 * for the query, in its order. Picking one replaces the trigger and query with the mention and a
 * space. Pass `context.signal` to a `fetch` so a stale search is cancelled.
 */
export function mentionCompletions({ search, trigger = "@", spaced = true }: MentionCompletionsOptions): CompletionSource<MentionCompletion> {
  return (context) => {
    const at = context.trigger(trigger, { spaced });
    if (!at) return null;
    const answer = (found: readonly MentionAttrs[]): CompletionResult<MentionCompletion> => ({
      from: at.from,
      queryFrom: at.queryFrom,
      // `search` has already chosen and ordered them.
      filter: false,
      options: found.map((mention) => ({
        label: mention.label,
        mention,
        apply: (view, _, from, to) => void insertMention(mention, { from, to })(view.state, view.dispatch),
      })),
    });
    const found = search(at.query, context);
    return "then" in found ? found.then(answer) : answer(found);
  };
}
