import type { EmojiStore } from "@emoji-components/core";
import { addEffects, defineEffect, effectOf } from "@editor-components/core";
import { type Command, type EditorState, Plugin, PluginKey } from "prosemirror-state";

/** The editor's emoji data: the store `defineEmoji` was given, else one supplied since. */
interface Slot {
  own: EmojiStore | null;
  supplied: EmojiStore | null;
}

const key = new PluginKey<Slot>("emoji");
/** A store supplied since the editor was made. */
const supply = defineEffect<EmojiStore>();

/** The emoji data the editor's `:shortcode:` rule reads: the store `defineEmoji` was given, else one supplied since. */
export const getEmojiStore = (state: EditorState): EmojiStore | null => {
  const slot = key.getState(state);
  return slot?.own ?? slot?.supplied ?? null;
};

/**
 * Supply emoji data to an editor whose `defineEmoji` was given none, and start loading it. The
 * React parts supply emoji-components' store. Fails when the editor has its own store or this one.
 */
export const supplyEmojiStore =
  (store: EmojiStore): Command =>
  (state, dispatch) => {
    const slot = key.getState(state);
    if (!slot || slot.own || slot.supplied === store) return false;
    if (dispatch) {
      store.load().catch(() => {});
      dispatch(addEffects(state.tr, supply.of(store)).setMeta("addToHistory", false));
    }
    return true;
  };

/** Holds the store and starts loading its data once the editor is on the page. */
export const emojiStorePlugin = (own: EmojiStore | null) =>
  new Plugin<Slot>({
    key,
    state: {
      init: () => ({ own, supplied: null }),
      apply: (tr, slot) => {
        const supplied = effectOf(tr, supply);
        return supplied ? { ...slot, supplied } : slot;
      },
    },
    view() {
      own?.load().catch(() => {});
      return {};
    },
  });
