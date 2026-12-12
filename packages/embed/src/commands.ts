import { facetValue } from "@editor-components/core";
import { insertMedia, placeMedia, setMediaAttrs } from "@editor-components/media";
import { closeHistory } from "prosemirror-history";
import type { Attrs, NodeType } from "prosemirror-model";
import { type Command, type EditorState, NodeSelection, type Transaction } from "prosemirror-state";
import type { PastedLink } from "@editor-components/extensions/link";
import { isCaptioned } from "./plugin";
import { embedProviders, genericProvider, parseEmbedURL, type ResolvedEmbed, resolveEmbed } from "./providers";
import type { BookmarkAttrs, EmbedAttrs } from "./schema";

/** The link's frame, from the editor's providers; null when none takes it. */
export const resolveIn = (state: EditorState, url: string): ResolvedEmbed | null => resolveEmbed(url, facetValue(state, embedProviders));

/** An embed's attributes for a resolved link: a new frame starts at its provider's size and shape. */
export const frameAttrs = (resolved: ResolvedEmbed): Partial<EmbedAttrs> => ({ url: resolved.url, aspectRatio: resolved.aspectRatio, height: null });

/**
 * An embed of `url`, selected, in place of an empty line or after the block the selection ends in.
 * Fails unless a provider takes the link. An empty embed waiting for a link, its picker open, is
 * media's `insertMedia("embed")`: the `/` menu's "Embed".
 */
export const insertEmbed =
  (url: string): Command =>
  (state, dispatch) => {
    const resolved = resolveIn(state, url);
    return !!resolved && insertMedia("embed", frameAttrs(resolved))(state, dispatch);
  };

/** A bookmark of `url`, selected, in place of an empty line or after the block the selection ends in. */
export const insertBookmark =
  (url: string): Command =>
  (state, dispatch) => {
    const href = parseEmbedURL(url)?.href;
    return !!href && insertMedia("bookmark", { url: href })(state, dispatch);
  };

/**
 * Change an embed's size or alignment, or a bookmark's card, not its `url` (the selected block's by
 * default); the block stays selected if it was. `setMediaLink` gives it another link.
 */
export const setEmbedAttrs =
  (attrs: Partial<EmbedAttrs> | Partial<BookmarkAttrs>, pos?: number): Command =>
  (state, dispatch) => {
    const at = pos ?? (state.selection instanceof NodeSelection ? state.selection.from : -1);
    const rest = Object.fromEntries(Object.entries(attrs).filter(([name]) => name !== "url"));
    return at >= 0 && isCaptioned(state.doc.nodeAt(at)) && setMediaAttrs(rest, at)(state, dispatch);
  };

/** `tr` with the block at `pos` turned into `type` with `attrs`, its caption kept. */
export function convertBlock(tr: Transaction, pos: number, type: NodeType, attrs: Attrs): Transaction {
  const node = tr.doc.nodeAt(pos);
  if (!node) throw new RangeError(`No block at ${pos} to make into ${type.name}`);
  const content = isCaptioned(node) ? node.content : undefined;
  return placeMedia(tr, pos, pos + node.nodeSize, type.create(attrs, content));
}

/** What a pasted link can become here. */
export type PasteAs = "embed" | "bookmark";

/**
 * Turn a link just pasted alone on its line (the paste menu's `PastedLink`) into an embed or a
 * bookmark, in place of the line, keeping its caption empty. Fails when the link isn't the whole
 * line, and for an embed when no provider but the generic one takes it: the paste menu offers only
 * what applies. `pasteLinkAs` from `@editor-components/extensions/link` runs it as an undo step of its own.
 */
export const pasteAs =
  (kind: PasteAs, link: PastedLink): Command =>
  (state, dispatch) => {
    const tr = pastedAs(state, kind, link);
    if (tr) dispatch?.(tr);
    return !!tr;
  };

/** The transaction `pasteAs` dispatches, or null where it doesn't apply. */
export function pastedAs(state: EditorState, kind: PasteAs, link: PastedLink): Transaction | null {
  const $line = state.doc.resolve(link.from);
  const line = $line.parent;
  if ($line.depth === 0 || !line.isTextblock || link.from !== $line.start() || link.to !== $line.end()) return null;
  const type = state.schema.nodes[kind];
  const resolved = kind === "embed" ? resolveIn(state, link.url) : null;
  if (!type || (kind === "embed" && (!resolved || resolved.provider.name === genericProvider.name))) return null;
  const url = parseEmbedURL(link.url)?.href;
  if (!url || !$line.node(-1).canReplaceWith($line.index(-1), $line.index(-1) + 1, type)) return null;
  return convertBlock(closeHistory(state.tr), $line.before(), type, resolved ? frameAttrs(resolved) : { url }).scrollIntoView();
}

/** Turn the embed or bookmark at `pos` into the other kind, keeping its link and caption. */
export const convertEmbed =
  (to: "embed" | "bookmark", pos: number): Command =>
  (state, dispatch) => {
    const node = state.doc.nodeAt(pos);
    const type = state.schema.nodes[to];
    if (!node || !isCaptioned(node) || !type || node.type === type || !node.attrs.url) return false;
    const resolved = to === "embed" ? resolveIn(state, node.attrs.url) : null;
    if (to === "embed" && !resolved) return false;
    dispatch?.(convertBlock(closeHistory(state.tr), pos, type, resolved ? frameAttrs(resolved) : { url: node.attrs.url }).scrollIntoView());
    return true;
  };
