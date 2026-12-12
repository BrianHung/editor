import type { EmojiStore } from "@emoji-components/core";
import { addEffects, defineEffect, defineFacet, effectsIn, facetValue, onEffect } from "@editor-components/core";
import { type Command, type EditorState, Plugin, PluginKey } from "prosemirror-state";
import type { EmojiCompletionsOptions } from "./completions";

/** What `defineEmoji` was given: its store, and whether the data waits to load until a `:` query asks for it. */
export interface EmojiConfig {
  store: EmojiStore | null;
  lazy: boolean;
}

/**
 * The editor's emoji configuration, fixed for its life: each field the first (highest) `defineEmoji`
 * that sets it gives, as CodeMirror's `combineConfig` merges.
 */
export const emojiConfig = defineFacet<{ store: EmojiStore | undefined; lazy: boolean | undefined }, EmojiConfig>({
  static: true,
  name: "emojiConfig",
  combine: (inputs) => ({
    store: inputs.find((input) => input.store)?.store ?? null,
    lazy: inputs.find((input) => input.lazy !== undefined)?.lazy ?? false,
  }),
});

/** What changes while the editor runs: a store supplied since it was made, and how the `:` list offers emoji. */
interface Slot {
  supplied: EmojiStore | null;
  /** Over `emojiCompletions`' own options: `configureEmojiCompletions`'. */
  completions: EmojiCompletionsOptions;
}

const key = new PluginKey<Slot>("emoji");
/** A store supplied since the editor was made. */
const supply = defineEffect<EmojiStore>({ set: true });
/** How the `:` list offers emoji from now on. */
const configured = defineEffect<EmojiCompletionsOptions>({ set: true });
/** An emoji, by its unified code in the skin tone it went in with, put in by the `:shortcode:` rule. */
export const typedEmoji = defineEffect<string>();

const noOptions: EmojiCompletionsOptions = {};

/** The emoji data the editor's `:shortcode:` rule reads: the store `defineEmoji` was given, else one supplied since. */
export const emojiStoreOf = (state: EditorState): EmojiStore | null => facetValue(state, emojiConfig).store ?? key.getState(state)?.supplied ?? null;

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
    const config = facetValue(state, emojiConfig);
    if (!slot || config.store || slot.supplied === store) return false;
    if (dispatch) {
      if (!config.lazy) store.load().catch(() => {});
      dispatch(addEffects(state.tr, supply.of(store)).setMeta("addToHistory", false));
    }
    return true;
  };

/**
 * Say how the `:` list offers emoji while the editor runs: how many, after how many characters, and
 * matched how. Each option given wins over the one `defineEmojiCompletions` was given, and one left out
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

/** Holds what changes while the editor runs and, unless `lazy`, starts loading the data once the editor is on the page. */
export const emojiPlugin = new Plugin<Slot>({
  key,
  state: {
    init: () => ({ supplied: null, completions: noOptions }),
    apply: (tr, slot) => {
      let next = slot;
      for (const effect of effectsIn(tr)) {
        if (effect.is(supply)) next = { ...next, supplied: effect.value };
        else if (effect.is(configured)) next = { ...next, completions: effect.value };
      }
      return next;
    },
  },
  view(view) {
    const { store, lazy } = facetValue(view.state, emojiConfig);
    if (!lazy) store?.load().catch(() => {});
    return {};
  },
});

/** Each emoji the `:shortcode:` rule puts in counts as a use, as one picked from a list does. */
export const recordTypedEmoji = onEffect(typedEmoji, (unified, { state }) => {
  emojiStoreOf(state)?.select(unified);
});
