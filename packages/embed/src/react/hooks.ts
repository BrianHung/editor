import { convertEmbed, genericProvider, type PastedLink, pastedLink, resolveIn } from "@editor-components/embed";
import { type UseMediaPicker, type UseMediaToolbar, useMediaPicker, useMediaToolbar } from "@editor-components/media/react";
import { shallowEqual, useCommand, useEditorState } from "@editor-components/react";
import { useCallback } from "react";

const EMBED = ["embed"] as const;
const BLOCKS = ["embed", "bookmark"] as const;

/** The open embed picker: the media picker of an embed, where it takes its link. */
export interface UseEmbedPicker extends UseMediaPicker {
  /** @deprecated Use `src`: the embed's link now. */
  url: string;
}

/** The embed picker open in the nearest `<Editor.Root>`. It has no look: put a field of your own in a popover while `open`. */
export function useEmbedPicker(): UseEmbedPicker {
  const picker = useMediaPicker(EMBED);
  return { ...picker, url: picker.src };
}

/** The embed or bookmark a toolbar is for, and what can be done to it: the media toolbar, with the provider and converting. */
export interface UseEmbedToolbar extends UseMediaToolbar {
  kind: "embed" | "bookmark" | null;
  /** The link, as `src` has it. */
  url: string;
  /** The provider's name for people (`"YouTube"`), for an embed. */
  provider: string | null;
  /** It has a width narrower than the column, so its alignment shows. */
  sized: boolean;
  /** Show it as the other kind: an embed as a bookmark card, a bookmark as an embed (when a provider takes its link). */
  convert: () => void;
  /** Whether `convert` would do anything. */
  canConvert: boolean;
}

/** The embed or bookmark selected whole, or under the pointer, in the nearest `<Editor.Root>`. */
export function useEmbedToolbar(): UseEmbedToolbar {
  const toolbar = useMediaToolbar(BLOCKS);
  const { pos, type, src } = toolbar;
  const kind = type as "embed" | "bookmark" | null;
  const extra = useEditorState((state) => {
    if (!kind || !src) return { provider: null, canConvert: false };
    const resolved = resolveIn(state, src);
    return {
      provider: kind === "embed" ? (resolved?.provider.title ?? null) : null,
      canConvert: kind === "embed" ? !!state.schema.nodes.bookmark : !!resolved && resolved.provider.name !== genericProvider.name,
    };
  }, shallowEqual);
  const run = useCommand();
  return {
    ...toolbar,
    ...extra,
    kind,
    url: src,
    sized: kind === "embed" && toolbar.width !== null,
    convert: useCallback(() => pos !== null && kind && run(convertEmbed(pos, kind === "embed" ? "bookmark" : "embed")), [run, pos, kind]),
  };
}

/** The link just pasted on an empty line, for a "Paste as" menu (`pasteChoices`, `pasteAs`). */
export function usePastedLink(): PastedLink | null {
  return useEditorState(pastedLink, shallowEqual);
}
