import { emojiConfig, emojiStoreOf, suppliedStore } from "#internal";
import type { EmojiStore } from "@emoji-components/core";
import { useCompartment, useEditorState, useEditorView } from "@editor-components/react";
import { useEmojiStore } from "emoji-components";
import { useEffect, useMemo, useSyncExternalStore } from "react";

/**
 * The emoji data this editor uses: the store `defineEmoji({ store })` was given, else
 * emoji-components' store (an `EmojiProvider`'s, or its shared one), which it supplies to the
 * editor as it mounts, so the `:shortcode:` rule, the `:` list and the picker share a skin tone and
 * frequently used emoji. Re-renders when the data loads. The editor loads it, when `defineEmoji`
 * says; drawn with no view (`Editor.Static`), this does.
 */
export function useEditorEmojiStore(): EmojiStore {
  const view = useEditorView();
  const context = useEmojiStore();
  const store = useEditorState(emojiStoreOf) ?? context;
  useCompartment(
    suppliedStore,
    useMemo(() => emojiConfig.of({ store: context, lazy: undefined }), [context]),
  );
  useEffect(() => {
    if (!view) store.load().catch(() => {});
  }, [view, store]);
  useSyncExternalStore(store.subscribe, store.version, store.version);
  return store;
}
