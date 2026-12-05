import { type EmojiMatch, insertEmoji, searchEmoji } from "@editor-components/emoji";
import { useSuggestionMenu } from "@editor-components/react";
import type { EditorView } from "prosemirror-view";
import { useCallback } from "react";
import { useEditorEmojiStore } from "./store";

/** Options for `useEmojiMenu`. */
export interface UseEmojiMenuOptions {
  /** The trigger's name in `defineTrigger({ chars })`. Defaults to `"emoji"`. */
  kind?: string;
  /** How many emoji it offers. Defaults to 8. */
  limit?: number;
  /** How many characters after the colon before it offers any. Defaults to 2, so `:D` stays text. */
  minQuery?: number;
  /** Do what was picked. Defaults to inserting the emoji as text. The trigger and query are already gone. */
  onSelect?: (match: EmojiMatch, view: EditorView) => void;
}

/**
 * The `:` menu: emoji whose shortcodes or keywords match what follows the colon, best first, through
 * `useSuggestionMenu`. Picking one counts it as used and inserts it. Needs
 * `defineTrigger({ chars: { ":": "emoji" } })`, and `defineEmoji()`, which closes it on an emoticon
 * (`:)`) so the Enter after one reaches the editor.
 */
export function useEmojiMenu({ kind = "emoji", limit = 8, minQuery = 2, onSelect }: UseEmojiMenuOptions = {}) {
  const store = useEditorEmojiStore();
  // Read after the hook above subscribed: a new version when the data loads.
  const version = store.version();
  // biome-ignore lint/correctness/useExhaustiveDependencies: `version` changes when the data loads, so the results do too.
  const items = useCallback((query: string) => ([...query].length < minQuery ? [] : searchEmoji(store, query, { limit })), [store, version, limit, minQuery]);
  return useSuggestionMenu<EmojiMatch>({
    kind,
    items,
    itemToString: (match) => match.shortcode,
    itemKey: (match) => match.unified,
    onSelect: (match, view) => {
      store.select(match.unified);
      if (onSelect) onSelect(match, view);
      else insertEmoji(match.emoji)(view.state, view.dispatch);
    },
  });
}
