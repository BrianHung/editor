import { facetValue } from "@editor-components/core";
import { closeHistory } from "prosemirror-history";
import type { Node, NodeType } from "prosemirror-model";
import { type Command, type EditorState, NodeSelection, TextSelection, type Transaction } from "prosemirror-state";
import { embedPicker, isCaptioned, onEmptyLine, type PastedLink, pastedLink, setEmbedPicker } from "./plugin";
import { embedProviders, parseEmbedURL, type ResolvedEmbed, resolveEmbed } from "./providers";
import type { BookmarkAttrs, EmbedAttrs } from "./schema";

/** The link's frame, from the editor's providers; null when none takes it. */
export const resolveIn = (state: EditorState, url: string): ResolvedEmbed | null => resolveEmbed(url, facetValue(state, embedProviders));

/** An embed's attributes for a resolved link: a new frame starts at its provider's size. */
const frameAttrs = (resolved: ResolvedEmbed) => ({
  url: resolved.url,
  src: resolved.src,
  provider: resolved.provider.name,
  aspect: resolved.aspectRatio,
  height: null,
});

/** The embed or bookmark the selection is on: selected whole, or with the cursor in its caption. */
export interface SelectedBlock {
  pos: number;
  node: Node;
  inCaption: boolean;
}

/** The embed or bookmark the selection is on, if it is on one. */
export function selectedEmbed(state: EditorState, name?: "embed" | "bookmark"): SelectedBlock | null {
  const { selection } = state;
  const fits = (node: Node) => (name ? node.type.name === name : isCaptioned(node));
  if (selection instanceof NodeSelection) return fits(selection.node) ? { pos: selection.from, node: selection.node, inCaption: false } : null;
  const { $from, $to } = selection;
  if ($from.depth > 0 && fits($from.parent) && $from.sameParent($to)) return { pos: $from.before(), node: $from.parent, inCaption: true };
  return null;
}

/**
 * Put `node` in for the empty line the cursor is on, or after the block the selection ends in,
 * selected. Keeps a line below it to write on.
 */
function placeBlock(state: EditorState, node: Node): Transaction | null {
  const { $to } = state.selection;
  const block = $to.depth === 0 ? null : $to.node(1);
  const emptyLine = onEmptyLine(state) && $to.depth === 1;
  const at = !block ? $to.pos : emptyLine ? $to.before(1) : $to.after(1);
  const $at = state.doc.resolve(at);
  if (!$at.parent.canReplaceWith($at.index(), $at.index() + (emptyLine ? 1 : 0), node.type)) return null;
  const tr = state.tr.replaceWith(at, emptyLine ? at + block!.nodeSize : at, node);
  const after = at + node.nodeSize;
  const paragraph = state.schema.nodes.paragraph;
  if (after === tr.doc.content.size && paragraph) tr.insert(after, paragraph.create());
  return tr.setSelection(NodeSelection.create(tr.doc, at)).scrollIntoView();
}

/**
 * An embed, selected, in place of an empty line or after the block the selection ends in. With a
 * link it embeds it, and fails unless a provider takes it; without, it waits for one with its
 * picker open: the `/` menu's "Embed".
 */
export const insertEmbed =
  (url?: string): Command =>
  (state, dispatch) => {
    const type = state.schema.nodes.embed;
    if (!type) return false;
    const resolved = url === undefined ? null : resolveIn(state, url);
    if (url !== undefined && !resolved) return false;
    const tr = placeBlock(state, type.create(resolved ? frameAttrs(resolved) : null));
    if (!tr) return false;
    if (dispatch) dispatch(resolved ? tr : setEmbedPicker(tr, tr.selection.from));
    return true;
  };

/** A bookmark of `url`, selected, in place of an empty line or after the block the selection ends in. */
export const insertBookmark =
  (url: string): Command =>
  (state, dispatch) => {
    const type = state.schema.nodes.bookmark;
    const href = parseEmbedURL(url)?.href;
    if (!type || !href) return false;
    const tr = placeBlock(state, type.create({ url: href }));
    if (!tr) return false;
    dispatch?.(tr);
    return true;
  };

/**
 * Embed `url` in the embed at `pos`, keeping its width, alignment and caption. Fails, changing
 * nothing, unless a provider takes the link. Closes the picker.
 */
export const setEmbedURL =
  (pos: number, url: string): Command =>
  (state, dispatch) => {
    const node = state.doc.nodeAt(pos);
    const resolved = resolveIn(state, url);
    if (node?.type.name !== "embed" || !resolved) return false;
    if (dispatch) {
      const tr = state.tr.setNodeMarkup(pos, undefined, { ...node.attrs, ...frameAttrs(resolved) });
      dispatch(setEmbedPicker(tr.setSelection(NodeSelection.create(tr.doc, pos)), null));
    }
    return true;
  };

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

/** Remove the embed or bookmark at `pos`, leaving the cursor where it was. */
export const removeEmbed =
  (pos: number): Command =>
  (state, dispatch) => {
    const node = state.doc.nodeAt(pos);
    if (!node || !isCaptioned(node)) return false;
    if (dispatch) {
      const tr = state.tr.delete(pos, pos + node.nodeSize);
      dispatch(tr.setSelection(TextSelection.near(tr.doc.resolve(Math.min(pos, tr.doc.content.size)))).scrollIntoView());
    }
    return true;
  };

/** Open the picker of the embed at `pos`, to give it a link or another one. */
export const openEmbedPicker =
  (pos: number): Command =>
  (state, dispatch) => {
    if (state.doc.nodeAt(pos)?.type.name !== "embed") return false;
    dispatch?.(setEmbedPicker(state.tr.setSelection(NodeSelection.create(state.doc, pos)), pos));
    return true;
  };

/** Close the embed picker. */
export const closeEmbedPicker = (): Command => (state, dispatch) => {
  if (embedPicker(state) === null) return false;
  dispatch?.(setEmbedPicker(state.tr, null));
  return true;
};

/** Go to the caption of the selected embed or bookmark (at its end), or back to the block from an empty one (⌘⌥M). */
export const toggleEmbedCaption = (): Command => (state, dispatch) => {
  const found = selectedEmbed(state);
  if (!found) return false;
  if (dispatch) {
    const { pos, node, inCaption } = found;
    const selection = inCaption ? NodeSelection.create(state.doc, pos) : TextSelection.create(state.doc, pos + 1 + node.content.size);
    dispatch(state.tr.setSelection(selection).scrollIntoView());
  }
  return true;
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
  if (resolved && resolved.provider.name !== "iframe" && state.schema.nodes.embed) choices.push({ kind: "embed", provider: resolved.provider });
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

export { embedPicker };
