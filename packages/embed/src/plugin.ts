import { addEffects, changedRanges, defineEffect, effectOf, facetValue, isRemoteTransaction } from "@editor-components/core";
import type { Node } from "prosemirror-model";
import { type EditorState, Plugin, PluginKey, TextSelection, type Transaction } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { embedProviders, genericProvider, parseEmbedURL, resolveEmbed } from "./providers";
import { type BookmarkAttrs, bookmarkAttrsOf } from "./schema";

/** What a page says about itself, for a bookmark's card. Any of it may be missing. */
export type BookmarkMetadata = Partial<Pick<BookmarkAttrs, "title" | "description" | "image" | "icon">>;

/**
 * Looks up a page's title, description, picture and icon: your server reading its `<meta>` tags,
 * or a service. The editor never fetches anything itself.
 */
export type FetchBookmark = (url: string, signal: AbortSignal) => Promise<BookmarkMetadata | null>;

/** What a supported link pasted on an empty line becomes. */
export type EmbedPaste = "menu" | "embed" | "link";

/** The block types whose caption is their content: embeds and bookmarks. */
const CAPTIONED = new Set(["embed", "bookmark"]);
export const isCaptioned = (node: Node | null | undefined): boolean => !!node && CAPTIONED.has(node.type.name);

// ── A link just pasted on an empty line, for a menu to offer it as an embed or a bookmark ──

/** A link pasted on a line of its own, still as it was pasted. */
export interface PastedLink {
  from: number;
  to: number;
  url: string;
}

const pastedKey = new PluginKey<PastedLink | null>("embed-pasted");
/** A link just pasted as a link, which a menu offers to turn into an embed or a bookmark. */
const pastedEffect = defineEffect<PastedLink>();

/**
 * The link just pasted on an empty line, until anything else changes: what a "Paste as" menu
 * offers to turn into an embed or a bookmark (`pasteAs`).
 */
export const pastedLinkOf = (state: EditorState): PastedLink | null => pastedKey.getState(state) ?? null;

/** Whether the text is one `https:` link and nothing else. */
const lonePastedURL = (text: string) => (/^https:\/\/\S+$/i.test(text) ? parseEmbedURL(text) : null);

/** Put `href` in as the line's text, linked where the schema has links, and the cursor after it. */
function insertLink(state: EditorState, href: string): Transaction {
  const { from } = state.selection;
  const link = state.schema.marks.link;
  const tr = state.tr.insertText(href, from);
  if (link) tr.addMark(from, from + href.length, link.create({ href }));
  return tr.setSelection(TextSelection.create(tr.doc, from + href.length));
}

/**
 * What embeds do with a link pasted alone on an empty line, as media's `pasteURL` asks them (after
 * image and video files): with `"menu"` it goes in as a link that `pastedLinkOf` offers to turn into an
 * embed or a bookmark; with `"embed"` one a provider (other than the generic one) takes is embedded,
 * and undo gives the link back; with `"link"` it is left to the text.
 */
export function pasteEmbedLink(
  paste: EmbedPaste,
  toEmbed: (state: EditorState, link: PastedLink) => Transaction | null,
): (view: EditorView, url: string) => boolean {
  return (view, text) => {
    const url = paste === "link" ? null : lonePastedURL(text);
    if (!url) return false;
    const from = view.state.selection.from;
    const link: PastedLink = { from, to: from + text.length, url: url.href };
    if (paste === "menu") {
      view.dispatch(addEffects(insertLink(view.state, text), pastedEffect.of(link)));
      return true;
    }
    const providers = facetValue(view.state, embedProviders).filter((p) => p.name !== genericProvider.name);
    if (!resolveEmbed(url.href, providers)) return false;
    // The link goes in first, so undo gives it back as text.
    view.dispatch(insertLink(view.state, text));
    const tr = toEmbed(view.state, link);
    if (tr) view.dispatch(tr);
    return true;
  };
}

/** Every node of a type in the ranges, once each. */
function nodesIn(doc: Node, ranges: { from: number; to: number }[], name: string): { node: Node; pos: number }[] {
  const seen = new Set<number>();
  const out: { node: Node; pos: number }[] = [];
  for (const { from, to } of ranges)
    doc.nodesBetween(Math.max(0, from - 1), Math.min(doc.content.size, to + 1), (node, pos) => {
      if (node.type.name === name && !seen.has(pos)) {
        seen.add(pos);
        out.push({ node, pos });
      }
      return node.isBlock && !node.isTextblock;
    });
  return out;
}

/** Bookmarks put in here without a card, to look up; each with a running count. */
type Lookups = readonly { serial: number; url: string }[];
const bookmarkLookups = new PluginKey<Lookups>("embed-bookmarks");

/** Embeds and bookmarks: links pasted on empty lines, and bookmark cards filled in by `fetchBookmark`. */
export function embedPlugins({ fetchBookmark }: { fetchBookmark: FetchBookmark | undefined }): Plugin[] {
  const pasted = new Plugin<PastedLink | null>({
    key: pastedKey,
    state: {
      init: () => null,
      apply(tr, link) {
        const pasted = effectOf(tr, pastedEffect);
        if (pasted) return pasted;
        // Typing, a click or another paste: it is just a link now.
        return link && (tr.docChanged || tr.selectionSet) ? null : link;
      },
    },
  });
  return fetchBookmark ? [pasted, bookmarkPlugin(fetchBookmark)] : [pasted];
}

/**
 * Fills in the cards of bookmarks put in here without a title, asking `fetchBookmark` once per link.
 * Only the peer that put a bookmark in looks it up; the others get its card with the edit.
 */
function bookmarkPlugin(fetchBookmark: FetchBookmark) {
  return new Plugin<Lookups>({
    key: bookmarkLookups,
    state: {
      init: () => [],
      apply(tr, lookups, _old, state) {
        if (!tr.docChanged || isRemoteTransaction(tr, state)) return lookups;
        let serial = lookups.at(-1)?.serial ?? 0;
        const add = nodesIn(tr.doc, changedRanges([tr]), "bookmark")
          .map(({ node }) => bookmarkAttrsOf(node))
          .filter(({ url, title }) => url && title === null)
          .map(({ url }) => ({ serial: ++serial, url }));
        return add.length ? [...lookups, ...add].slice(-32) : lookups;
      },
    },
    view(view) {
      const asked = new Set<string>();
      const controller = new AbortController();
      let seen = bookmarkLookups.getState(view.state)?.at(-1)?.serial ?? 0;
      return {
        update(view) {
          for (const { serial, url } of bookmarkLookups.getState(view.state) ?? []) {
            if (serial <= seen) continue;
            seen = serial;
            if (asked.has(url)) continue;
            asked.add(url);
            fetchBookmark(url, controller.signal).then(
              (meta) => meta && !view.isDestroyed && fill(view, url, meta),
              () => {},
            );
          }
        },
        destroy: () => controller.abort(),
      };
    },
  });
}

/** Every bookmark of `url` still without a title gets what was found, outside the undo history. */
function fill(view: EditorView, url: string, meta: BookmarkMetadata) {
  const tr = view.state.tr;
  const clean = (value: unknown, link = false) => {
    if (typeof value !== "string" || !value.trim()) return null;
    return link ? (parseEmbedURL(value)?.href ?? null) : value.trim();
  };
  view.state.doc.descendants((node, pos) => {
    if (node.type.name === "bookmark" && node.attrs.url === url && node.attrs.title === null) {
      tr.setNodeMarkup(pos, undefined, {
        ...node.attrs,
        title: clean(meta.title) ?? "",
        description: clean(meta.description),
        image: clean(meta.image, true),
        icon: clean(meta.icon, true),
      });
    }
    return node.isBlock && !node.isTextblock;
  });
  if (tr.docChanged) view.dispatch(tr.setMeta("addToHistory", false));
}
