import { closeTrigger, openTrigger } from "@editor-components/extensions/trigger";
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

/** What a shortcode can hold; anything else after the colon (`:)`, `:-/`) is an emoticon. */
const SHORTCODE_TEXT = /^[\p{L}\p{M}\p{N}_+\-']*$/u;

/**
 * Holds the store and starts loading its data once the editor is on the page. Closes the `trigger`
 * menu when an emoticon is typed, so the keys after `:)` reach the editor.
 */
export const emojiStorePlugin = (own: EmojiStore | null, trigger: string) =>
  new Plugin<Slot>({
    key,
    state: {
      // One slot per editor, kept as the state changes.
      init: () => ({ own, supplied: null }),
      apply: (_, slot) => slot,
    },
    appendTransaction(trs, _, state) {
      if (!trs.some((tr) => tr.docChanged)) return null;
      const open = openTrigger(state);
      return open?.kind === trigger && !SHORTCODE_TEXT.test(open.query) ? closeTrigger(state.tr) : null;
    },
    view() {
      own?.load().catch(() => {});
      return {};
    },
  });
