import {
  closeEmbedPicker,
  convertEmbed,
  type EmbedAlign,
  embedPicker,
  openEmbedPicker,
  type PastedLink,
  pastedLink,
  removeEmbed,
  resolveIn,
  selectedEmbed,
  setEmbedAttrs,
  setEmbedURL,
  toggleEmbedCaption,
} from "@editor-components/embed";
import { shallowEqual, useEditorState, useEditorView } from "@editor-components/react";
import type { Command } from "prosemirror-state";
import { useCallback } from "react";

const frameOf = (dom: unknown) => (dom instanceof Element ? (dom.querySelector("[data-slot=embed-frame],[data-slot=bookmark-card]") ?? dom) : null);

/** The open embed picker: where an embed takes its link. */
export interface UseEmbedPicker {
  open: boolean;
  /** The embed already has a link, which the new one replaces. */
  replacing: boolean;
  /** Its link now, to start the field from. */
  url: string;
  /** Whether a link would embed: a provider takes it. */
  accepts: (url: string) => boolean;
  /** Embed `url`. Returns false, changing nothing, unless a provider takes it. */
  submit: (url: string) => boolean;
  /** Close. The text gets focus back unless `focusText` is false (a click went elsewhere). */
  close: (focusText?: boolean) => void;
  /** The embed, to position the picker against. */
  anchor: () => Element | null;
}

/** The embed picker open in the nearest `<Editor.Root>`. It has no look: put a field of your own in a popover while `open`. */
export function useEmbedPicker(): UseEmbedPicker {
  const view = useEditorView();
  const picker = useEditorState((state) => {
    const pos = embedPicker(state);
    const node = pos === null ? null : state.doc.nodeAt(pos);
    return node ? { pos: pos!, url: node.attrs.url as string } : null;
  }, shallowEqual);
  const pos = picker?.pos ?? null;
  return {
    open: pos !== null,
    replacing: !!picker?.url,
    url: picker?.url ?? "",
    accepts: useCallback((url: string) => !!view && !!resolveIn(view.state, url), [view]),
    submit: useCallback(
      (url: string) => {
        if (!view || pos === null) return false;
        const done = setEmbedURL(pos, url)(view.state, view.dispatch);
        if (done) view.focus();
        return done;
      },
      [view, pos],
    ),
    close: useCallback(
      (focusText = true) => {
        if (!view) return;
        closeEmbedPicker()(view.state, view.dispatch);
        if (focusText) view.focus();
      },
      [view],
    ),
    anchor: useCallback(() => (pos === null ? null : frameOf(view?.nodeDOM(pos))), [view, pos]),
  };
}

/** The embed or bookmark selected whole, and what can be done to it: what a block toolbar is built from. */
export interface UseEmbedToolbar {
  open: boolean;
  kind: "embed" | "bookmark" | null;
  url: string;
  /** The provider's name for people (`"YouTube"`), for an embed. */
  provider: string | null;
  align: EmbedAlign;
  /** It has a width narrower than the column, so its alignment shows. */
  sized: boolean;
  /** It has a caption. */
  caption: boolean;
  setAlign: (align: EmbedAlign) => void;
  /** Go to its caption (⌘⌥M). */
  toggleCaption: () => void;
  /** Open the picker to give the embed another link. */
  replace: () => void;
  /** Show it as the other kind: an embed as a bookmark card, a bookmark as an embed (when a provider takes its link). */
  convert: () => void;
  /** Whether `convert` would do anything. */
  canConvert: boolean;
  remove: () => void;
  /** The frame or card, to position a toolbar against. */
  anchor: () => Element | null;
}

/** The embed or bookmark selected whole in the nearest `<Editor.Root>`. */
export function useEmbedToolbar(): UseEmbedToolbar {
  const view = useEditorView();
  const block = useEditorState((state) => {
    const found = selectedEmbed(state);
    if (!found || found.inCaption || !found.node.attrs.url) return null;
    const { node, pos } = found;
    const kind = node.type.name as "embed" | "bookmark";
    const resolved = resolveIn(state, node.attrs.url);
    return {
      pos,
      kind,
      url: node.attrs.url as string,
      provider: kind === "embed" ? (resolved?.provider.title ?? null) : null,
      align: (node.attrs.align ?? "center") as EmbedAlign,
      sized: kind === "embed" && node.attrs.width !== null,
      caption: node.content.size > 0,
      canConvert: kind === "embed" ? !!state.schema.nodes.bookmark : !!resolved && resolved.provider.name !== "iframe",
    };
  }, shallowEqual);
  const pos = block?.pos ?? null;
  const run = useCallback(
    (command: Command, focus = true) => {
      if (!view) return;
      command(view.state, view.dispatch, view);
      if (focus) view.focus();
    },
    [view],
  );
  return {
    open: !!block,
    kind: block?.kind ?? null,
    url: block?.url ?? "",
    provider: block?.provider ?? null,
    align: block?.align ?? "center",
    sized: !!block?.sized,
    caption: !!block?.caption,
    canConvert: !!block?.canConvert,
    setAlign: useCallback((align: EmbedAlign) => pos !== null && run(setEmbedAttrs(pos, { align })), [run, pos]),
    toggleCaption: useCallback(() => run(toggleEmbedCaption()), [run]),
    replace: useCallback(() => pos !== null && run(openEmbedPicker(pos), false), [run, pos]),
    convert: useCallback(() => pos !== null && block && run(convertEmbed(pos, block.kind === "embed" ? "bookmark" : "embed")), [run, pos, block]),
    remove: useCallback(() => pos !== null && run(removeEmbed(pos)), [run, pos]),
    anchor: useCallback(() => (pos === null ? null : frameOf(view?.nodeDOM(pos))), [view, pos]),
  };
}

/** The link just pasted on an empty line, for a "Paste as" menu (`pasteChoices`, `pasteAs`). */
export function usePastedLink(): PastedLink | null {
  return useEditorState(pastedLink, shallowEqual);
}
