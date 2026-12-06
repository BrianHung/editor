import type { EmojiStore } from "@emoji-components/core";
import { type EditorState, Plugin, PluginKey } from "prosemirror-state";

/** The editor's emoji data: the store `defineEmoji` was given, else one a React part supplied. */
interface Slot {
  own: EmojiStore | null;
  supplied: EmojiStore | null;
}

const key = new PluginKey<Slot>("emoji");

/** The emoji data the editor's `:shortcode:` rule reads: the store `defineEmoji` was given, else one supplied since. */
export const getEmojiStore = (state: EditorState): EmojiStore | null => {
  const slot = key.getState(state);
  return slot?.own ?? slot?.supplied ?? null;
};

/**
 * Supply emoji data to an editor whose `defineEmoji` was given none. It is configuration, not
 * content, so it takes no transaction. The React parts supply emoji-components' store. Returns
 * whether the editor took it.
 */
export function supplyEmojiStore(state: EditorState, store: EmojiStore): boolean {
  const slot = key.getState(state);
  if (!slot || slot.own) return false;
  slot.supplied = store;
  store.load().catch(() => {});
  return true;
}

/** Holds the store and starts loading its data once the editor is on the page. */
export const emojiStorePlugin = (own: EmojiStore | null) =>
  new Plugin<Slot>({
    key,
    state: {
      // One slot per editor, kept as the state changes.
      init: () => ({ own, supplied: null }),
      apply: (_, slot) => slot,
    },
    view() {
      own?.load().catch(() => {});
      return {};
    },
  });
