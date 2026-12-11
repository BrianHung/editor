import type { EmojiStore } from "@emoji-components/core";
import { addEffects, defineEffect, effectOf } from "@editor-components/core";
import { type Command, type EditorState, Plugin, PluginKey } from "prosemirror-state";
import type { EmojiCompletionsOptions } from "./completions";

/** The editor's emoji data: the store `defineEmoji` was given, else one supplied since; and how the `:` list offers it. */
interface Slot {
  own: EmojiStore | null;
  supplied: EmojiStore | null;
  /** Whether its data waits to load until a `:` query asks for it. */
  lazy: boolean;
  /** How the `:` list offers emoji, over `emojiCompletions`' own options: `configureEmojiCompletions`'. */
  completions: EmojiCompletionsOptions;
}

const key = new PluginKey<Slot>("emoji");
/** A store supplied since the editor was made. */
const supply = defineEffect<EmojiStore>({ set: true });
/** How the `:` list offers emoji from now on. */
const configured = defineEffect<EmojiCompletionsOptions>({ set: true });

const noOptions: EmojiCompletionsOptions = {};

/** The emoji data the editor's `:shortcode:` rule reads: the store `defineEmoji` was given, else one supplied since. */
export const emojiStoreOf = (state: EditorState): EmojiStore | null => {
  const slot = key.getState(state);
  return slot?.own ?? slot?.supplied ?? null;
};

/** How the `:` list offers emoji, as `configureEmojiCompletions` last said. */
export const configuredCompletionsOf = (state: EditorState): EmojiCompletionsOptions => key.getState(state)?.completions ?? noOptions;

/**
 * Supply emoji data to an editor whose `defineEmoji` was given none, and start loading it, unless
 * the editor loads it lazily. The React parts supply emoji-components' store. Fails when the editor
 * has its own store or this one.
 */
export const supplyEmojiStore =
  (store: EmojiStore): Command =>
  (state, dispatch) => {
    const slot = key.getState(state);
    if (!slot || slot.own || slot.supplied === store) return false;
    if (dispatch) {
      if (!slot.lazy) store.load().catch(() => {});
      dispatch(addEffects(state.tr, supply.of(store)).setMeta("addToHistory", false));
    }
    return true;
  };

/**
 * Say how the `:` list offers emoji while the editor runs: how many, after how many characters, and
 * matched how. Each option given wins over the one `emojiCompletions` was made with, and one left out
 * is that one again. `useEmojiCompletions(options)` runs it. Not an edit; fails when nothing changes.
 */
export const configureEmojiCompletions =
  ({ limit, minQuery, matchBy }: EmojiCompletionsOptions): Command =>
  (state, dispatch) => {
    const slot = key.getState(state);
    if (!slot) return false;
    const was = slot.completions;
    if (was.limit === limit && was.minQuery === minQuery && was.matchBy === matchBy) return false;
    dispatch?.(addEffects(state.tr, configured.of({ limit, minQuery, matchBy })).setMeta("addToHistory", false));
    return true;
  };

/** Holds the store and, unless `lazy`, starts loading its data once the editor is on the page. */
export const emojiStorePlugin = (own: EmojiStore | null, lazy = false) =>
  new Plugin<Slot>({
    key,
    state: {
      init: () => ({ own, supplied: null, lazy, completions: noOptions }),
      apply: (tr, slot) => {
        const supplied = effectOf(tr, supply);
        const completions = effectOf(tr, configured);
        return supplied || completions ? { ...slot, supplied: supplied ?? slot.supplied, completions: completions ?? slot.completions } : slot;
      },
    },
    view() {
      if (!lazy) own?.load().catch(() => {});
      return {};
    },
  });
