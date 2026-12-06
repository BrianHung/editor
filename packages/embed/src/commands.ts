import { facetValue } from "@editor-components/core";
import {
  closeMediaPicker,
  insertMedia,
  mediaPicker,
  openMediaPicker,
  removeMedia,
  type SelectedMedia,
  selectedMedia,
  setMediaLink,
  toggleMediaCaption,
} from "@editor-components/media";
import { closeHistory } from "prosemirror-history";
import type { NodeType } from "prosemirror-model";
import { type Command, type EditorState, NodeSelection, TextSelection, type Transaction } from "prosemirror-state";
import { isCaptioned, type PastedLink, pastedLink } from "./plugin";
import { embedProviders, genericProvider, parseEmbedURL, type ResolvedEmbed, resolveEmbed } from "./providers";
import type { BookmarkAttrs, EmbedAttrs } from "./schema";

/** The link's frame, from the editor's providers; null when none takes it. */
export const resolveIn = (state: EditorState, url: string): ResolvedEmbed | null => resolveEmbed(url, facetValue(state, embedProviders));

/** An embed's attributes for a resolved link: a new frame starts at its provider's size. */
export const frameAttrs = (resolved: ResolvedEmbed) => ({
  url: resolved.url,
  src: resolved.src,
  provider: resolved.provider.name,
  aspect: resolved.aspectRatio,
  height: null,
});

/** The embed or bookmark the selection is on: selected whole, or with the cursor in its caption. */
export type SelectedBlock = SelectedMedia;

/** The embed or bookmark (or only one kind, by `name`) the selection is on, if it is on one. */
export const selectedEmbed = (state: EditorState, name?: "embed" | "bookmark"): SelectedBlock | null => selectedMedia(state, name ?? ["embed", "bookmark"]);

/** An embed's or bookmark's position: `pos`, or the selected one's. */
const blockAt = (state: EditorState, pos?: number) => {
  const at = pos ?? selectedEmbed(state)?.pos;
  return at !== undefined && isCaptioned(state.doc.nodeAt(at)) ? at : undefined;
};

/**
 * An embed, selected, in place of an empty line or after the block the selection ends in. With a
 * link it embeds it, and fails unless a provider takes it; without, it waits for one with its
 * picker open: the `/` menu's "Embed".
 */
export const insertEmbed =
  (url?: string): Command =>
  (state, dispatch) => {
    const resolved = url === undefined ? null : resolveIn(state, url);
    if (url !== undefined && !resolved) return false;
    return insertMedia("embed", resolved ? frameAttrs(resolved) : {})(state, dispatch);
  };

/** A bookmark of `url`, selected, in place of an empty line or after the block the selection ends in. */
export const insertBookmark =
  (url: string): Command =>
  (state, dispatch) => {
    const href = parseEmbedURL(url)?.href;
    return !!href && insertMedia("bookmark", { url: href })(state, dispatch);
  };

/**
 * @deprecated Use `setMediaLink(pos, url)` from `@editor-components/media`, which also turns a
 * video file's link into a video block when `defineVideo` is there.
 */
export const setEmbedURL =
  (pos: number, url: string): Command =>
  (state, dispatch) =>
    state.doc.nodeAt(pos)?.type.name === "embed" && setMediaLink(pos, url)(state, dispatch);

/** Change an embed's size or alignment, or a bookmark's card; the block stays selected if it was. */
export const setEmbedAttrs =
  (pos: number, attrs: Partial<EmbedAttrs> | Partial<BookmarkAttrs>): Command =>
  (state, dispatch) => {
    const node = state.doc.nodeAt(pos);
    if (!node || !isCaptioned(node)) return false;
    if (dispatch) {
      const tr = state.tr;
      for (const [name, value] of Object.entries(attrs)) if (name in node.attrs && name !== "url") tr.setNodeAttribute(pos, name, value);
      if (state.selection instanceof NodeSelection && state.selection.from === pos) tr.setSelection(NodeSelection.create(tr.doc, pos));
      dispatch(tr);
    }
    return true;
  };

/** @deprecated Use `removeMedia(pos?)` from `@editor-components/media`. `pos` is now optional, the selected block by default. */
export const removeEmbed =
  (pos?: number): Command =>
  (state, dispatch) => {
    const at = blockAt(state, pos);
    return at !== undefined && removeMedia(at)(state, dispatch);
  };

/** @deprecated Use `openMediaPicker(pos?)` from `@editor-components/media`. `pos` is now optional, the selected embed by default. */
export const openEmbedPicker =
  (pos?: number): Command =>
  (state, dispatch) => {
    const at = blockAt(state, pos);
    return at !== undefined && state.doc.nodeAt(at)?.type.name === "embed" && openMediaPicker(at)(state, dispatch);
  };

/** @deprecated Use `closeMediaPicker()` from `@editor-components/media`. */
export const closeEmbedPicker = closeMediaPicker;

/** @deprecated Use `toggleMediaCaption()` from `@editor-components/media`. */
export const toggleEmbedCaption = (): Command => (state, dispatch) => !!selectedEmbed(state) && toggleMediaCaption()(state, dispatch);

/** @deprecated Use `mediaPicker` from `@editor-components/media`. The embed whose picker is open. */
export const embedPicker = (state: EditorState): number | null => {
  const pos = mediaPicker(state);
  return pos !== null && state.doc.nodeAt(pos)?.type.name === "embed" ? pos : null;
};

/** Turn the block at `pos` into `type` with `attrs`, keeping its caption, as a step of its own in the history. */
function convert(state: EditorState, pos: number, type: NodeType, attrs: Record<string, unknown>): Transaction {
  const node = state.doc.nodeAt(pos)!;
  const content = isCaptioned(node) ? node.content : undefined;
  const block = type.create(attrs, content);
  const tr = closeHistory(state.tr).replaceWith(pos, pos + node.nodeSize, block);
  // Keep a line below it to write on.
  const after = pos + block.nodeSize;
  if (after === tr.doc.content.size && state.schema.nodes.paragraph) tr.insert(after, state.schema.nodes.paragraph.create());
  return tr.setSelection(NodeSelection.create(tr.doc, pos)).scrollIntoView();
}

/** What a pasted link can become. */
export type PasteAs = "embed" | "bookmark" | "link";

/**
 * Turn the link just pasted on an empty line (`pastedLink`) into an embed or a bookmark, or keep
 * it as a link. Each is a step of its own, so undo gives the link back. Fails for an embed when no
 * provider takes the link, or when there is no pasted link.
 */
export const pasteAs =
  (kind: PasteAs, link?: PastedLink): Command =>
  (state, dispatch) => {
    const pasted = link ?? pastedLink(state);
    if (!pasted) return false;
    const $line = state.doc.resolve(pasted.from);
    if ($line.depth === 0 || !$line.parent.isTextblock) return false;
    const pos = $line.before();
    if (kind === "link") {
      // Already a link: only the menu closes, with the cursor after it.
      dispatch?.(state.tr.setSelection(TextSelection.create(state.doc, pasted.to)));
      return true;
    }
    const type = state.schema.nodes[kind];
    if (!type) return false;
    const resolved = kind === "embed" ? resolveIn(state, pasted.url) : null;
    if (kind === "embed" && !resolved) return false;
    if (!$line.node(-1).canReplaceWith($line.index(-1), $line.index(-1) + 1, type)) return false;
    dispatch?.(convert(state, pos, type, resolved ? frameAttrs(resolved) : { url: pasted.url }));
    return true;
  };

/** The paste-as menu's choices for the pasted link: an embed only when a provider (other than the generic one) takes it. */
export function pasteChoices(state: EditorState): { kind: PasteAs; provider: ResolvedEmbed["provider"] | null }[] {
  const pasted = pastedLink(state);
  if (!pasted) return [];
  const resolved = resolveIn(state, pasted.url);
  const choices: { kind: PasteAs; provider: ResolvedEmbed["provider"] | null }[] = [];
  if (resolved && resolved.provider.name !== genericProvider.name && state.schema.nodes.embed) choices.push({ kind: "embed", provider: resolved.provider });
  if (state.schema.nodes.bookmark) choices.push({ kind: "bookmark", provider: null });
  choices.push({ kind: "link", provider: null });
  // A link that is only a link has nothing to offer.
  return choices.length > 1 ? choices : [];
}

/** Turn the embed or bookmark at `pos` into the other kind, keeping its link and caption. */
export const convertEmbed =
  (pos: number, to: "embed" | "bookmark"): Command =>
  (state, dispatch) => {
    const node = state.doc.nodeAt(pos);
    const type = state.schema.nodes[to];
    if (!node || !isCaptioned(node) || !type || node.type === type || !node.attrs.url) return false;
    const resolved = to === "embed" ? resolveIn(state, node.attrs.url) : null;
    if (to === "embed" && !resolved) return false;
    dispatch?.(convert(state, pos, type, resolved ? frameAttrs(resolved) : { url: node.attrs.url }));
    return true;
  };
