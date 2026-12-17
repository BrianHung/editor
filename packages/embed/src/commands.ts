import { type Command, facetValue } from "@editor-components/core";
import { editorError } from "@editor-components/core/internal";

import { insertMedia, placeMedia, setMediaAttrs } from "@editor-components/media";
import { history } from "@editor-components/extensions/history";
import type { Attrs, NodeType } from "prosemirror-model";
import { type EditorState, NodeSelection, type Transaction } from "prosemirror-state";
import type { PastedLink } from "@editor-components/extensions/link";
import { isCaptioned } from "./plugin";
import { embedProvider, genericProvider, parseEmbedURL, type ResolvedEmbed, resolveEmbed } from "./providers";
import type { BookmarkAttrs, EmbedAttrs } from "./schema";
import { linkedURLOf } from "./schema";

/** The link's frame, from the editor's providers; null when none takes it. */
export const resolveIn = (state: EditorState, url: string): ResolvedEmbed | null => resolveEmbed(url, facetValue(state, embedProvider));

/** An embed's attributes for a resolved link: a new frame starts at its provider's size and shape. */
export const frameAttrs = (resolved: ResolvedEmbed): Partial<EmbedAttrs> => ({ url: resolved.url, aspectRatio: resolved.aspectRatio, height: null });

/** A command that inserts an embed of `url`, if a provider takes it, and selects it. */
export const insertEmbed =
  (url: string): Command =>
  (state, dispatch) => {
    const resolved = resolveIn(state, url);
    return !!resolved && insertMedia("embed", frameAttrs(resolved))(state, dispatch);
  };

/** A command that inserts a bookmark of `url` and selects it. */
export const insertBookmark =
  (url: string): Command =>
  (state, dispatch) => {
    const href = parseEmbedURL(url)?.href;
    return !!href && insertMedia("bookmark", { url: href })(state, dispatch);
  };

/** A command that sets an embed's or bookmark's attributes, other than its `url`. */
export const setEmbedAttrs =
  (attrs: Partial<EmbedAttrs> | Partial<BookmarkAttrs>, pos?: number): Command =>
  (state, dispatch) => {
    const at = pos ?? (state.selection instanceof NodeSelection ? state.selection.from : -1);
    const rest = Object.fromEntries(Object.entries(attrs).filter(([name]) => name !== "url"));
    return at >= 0 && isCaptioned(state.doc.nodeAt(at)) && setMediaAttrs(rest, { pos: at })(state, dispatch);
  };

/** `tr` with the block at `pos` turned into `type` with `attrs`, its caption kept. */
function convertBlock(tr: Transaction, pos: number, type: NodeType, attrs: Attrs): Transaction {
  const node = tr.doc.nodeAt(pos);
  if (!node) throw editorError("embed/no-block", `No block at ${pos} to make into ${type.name}`, { kind: RangeError });
  const content = isCaptioned(node) ? node.content : undefined;
  return placeMedia(tr, pos, pos + node.nodeSize, type.create(attrs, content));
}

/** What a pasted link can become here. */
export type PasteAs = "embed" | "bookmark";

/** A command that turns a link pasted alone on its line into an embed or a bookmark. */
export const pasteAs =
  (kind: PasteAs, link: PastedLink): Command =>
  (state, dispatch) => {
    const $line = state.doc.resolve(link.from);
    const line = $line.parent;
    if ($line.depth === 0 || !line.isTextblock || link.from !== $line.start() || link.to !== $line.end()) return false;
    const type = state.schema.nodes[kind];
    const resolved = kind === "embed" ? resolveIn(state, link.url) : null;
    if (!type || (kind === "embed" && (!resolved || resolved.provider.name === genericProvider.name))) return false;
    const url = parseEmbedURL(link.url)?.href;
    if (!url || !$line.node(-1).canReplaceWith($line.index(-1), $line.index(-1) + 1, type)) return false;
    dispatch?.(convertBlock(history.isolate(state.tr, "before"), $line.before(), type, resolved ? frameAttrs(resolved) : { url }).scrollIntoView());
    return true;
  };

/** A command that turns the embed or bookmark at `pos`, the selected one by default, into the other kind. */
export const convertEmbed =
  (to: "embed" | "bookmark", pos?: number): Command =>
  (state, dispatch) => {
    const at = pos ?? (state.selection instanceof NodeSelection ? state.selection.from : -1);
    const node = at >= 0 ? state.doc.nodeAt(at) : null;
    const type = state.schema.nodes[to];
    const url = node && linkedURLOf(node);
    if (!node || !isCaptioned(node) || !type || node.type === type || !url) return false;
    const resolved = to === "embed" ? resolveIn(state, url) : null;
    if (to === "embed" && !resolved) return false;
    dispatch?.(convertBlock(history.isolate(state.tr, "before"), at, type, resolved ? frameAttrs(resolved) : { url }).scrollIntoView());
    return true;
  };
