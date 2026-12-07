import { getEmojiStore, supplyEmojiStore } from "@editor-components/emoji";
import type { EmojiStore } from "@emoji-components/core";
import { useEditorView } from "@editor-components/react";
import { useEmojiStore } from "emoji-components";
import { useEffect, useSyncExternalStore } from "react";

/**
 * The emoji data this editor uses: the store `defineEmoji({ store })` was given, else
 * emoji-components' store (an `EmojiProvider`'s, or its shared one), which it supplies to the
 * editor, so the `:shortcode:` rule, the `:` menu and the picker share a skin tone and frequently
 * used emoji. Re-renders when the data loads.
 */
export function useEditorEmojiStore(): EmojiStore {
  const view = useEditorView();
  const context = useEmojiStore();
  const store = (view && getEmojiStore(view.state)) || context;
  useEffect(() => {
    if (view && !getEmojiStore(view.state)) supplyEmojiStore(context)(view.state, view.dispatch);
    store.load().catch(() => {});
  }, [view, store, context]);
  useSyncExternalStore(store.subscribe, store.version, store.version);
  return store;
}
