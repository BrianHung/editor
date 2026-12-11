import { addEffects, changedRanges, defineEffect, effectsOf, facetValue, isRemoteTransaction } from "@editor-components/core";
import type { PastedLink } from "@editor-components/extensions/link";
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

/** What a supported link pasted on an empty line becomes: see `EmbedOptions.paste`. */
export type EmbedPaste = "menu" | "embed" | "link";

/** The block types whose caption is their content: embeds and bookmarks. */
const CAPTIONED = new Set(["embed", "bookmark"]);
export const isCaptioned = (node: Node | null | undefined): boolean => !!node && CAPTIONED.has(node.type.name);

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
 * image and video files): with `"embed"` one a provider (other than the generic one) takes is
 * embedded, and undo gives the link back. Otherwise it is left to the text, where the paste menu
 * (`pasteLinkChoices`) offers to make it a bookmark or an embed.
 */
export function pasteEmbedLink(toEmbed: (state: EditorState, link: PastedLink) => Transaction | null): (view: EditorView, url: string) => boolean {
  return (view, text) => {
    const url = lonePastedURL(text);
    if (!url) return false;
    const from = view.state.selection.from;
    const link: PastedLink = { from, to: from + text.length, url: url.href };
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

/** The bookmark links put in here without a card: every one ever asked about, and those still being looked up. */
interface Lookups {
  readonly asked: ReadonlySet<string>;
  readonly pending: ReadonlySet<string>;
}
const bookmarkLookups = new PluginKey<Lookups>("embed-bookmarks");

/** A link's lookup settled, with a card or without one. */
const bookmarkSettled = defineEffect<string>();

/**
 * Whether `fetchBookmark` is still looking up `url` for a bookmark put in here. A bookmark with no
 * title that nobody is looking up (none was asked for, it found nothing, or another peer put it in)
 * isn't loading: it shows its link.
 */
export function isBookmarkPending(state: EditorState, url: string): boolean {
  return bookmarkLookups.getState(state)?.pending.has(url) ?? false;
}

/** Bookmark cards filled in by `fetchBookmark`. */
export function embedPlugins({ fetchBookmark }: { fetchBookmark: FetchBookmark | undefined }): Plugin[] {
  return fetchBookmark ? [bookmarkPlugin(fetchBookmark)] : [];
}

/**
 * Fills in the cards of bookmarks put in here without a title, asking `fetchBookmark` once per link.
 * Only the peer that put a bookmark in looks it up; the others get its card with the edit. A lookup
 * is pending from the edit that asks for it to the one that says it settled (`bookmarkSettled`), and
 * the plugin's view starts one for each link that became pending.
 */
function bookmarkPlugin(fetchBookmark: FetchBookmark) {
  return new Plugin<Lookups>({
    key: bookmarkLookups,
    state: {
      init: () => ({ asked: new Set(), pending: new Set() }),
      apply(tr, lookups, _old, state) {
        let { asked, pending } = lookups;
        const settled = effectsOf(tr, bookmarkSettled);
        if (settled.length) pending = new Set([...pending].filter((url) => !settled.includes(url)));
        if (tr.docChanged && !isRemoteTransaction(tr, state)) {
          const urls = new Set(
            nodesIn(tr.doc, changedRanges([tr]), "bookmark")
              .map(({ node }) => bookmarkAttrsOf(node))
              .filter(({ url, title }) => url && title === null && !asked.has(url))
              .map(({ url }) => url),
          );
          if (urls.size) {
            asked = new Set([...asked, ...urls]);
            pending = new Set([...pending, ...urls]);
          }
        }
        return pending === lookups.pending ? lookups : { asked, pending };
      },
    },
    view() {
      const controller = new AbortController();
      return {
        update(view, prevState) {
          const before = bookmarkLookups.getState(prevState)?.pending;
          const now = bookmarkLookups.getState(view.state)?.pending;
          if (!now || now === before) return;
          for (const url of now) {
            if (before?.has(url)) continue;
            const settle = (meta: BookmarkMetadata | null) => {
              if (view.isDestroyed) return;
              const tr = view.state.tr;
              if (meta) fill(tr, url, meta);
              view.dispatch(addEffects(tr, bookmarkSettled.of(url)).setMeta("addToHistory", false));
            };
            fetchBookmark(url, controller.signal).then(settle, () => settle(null));
          }
        },
        destroy: () => controller.abort(),
      };
    },
  });
}

/** Every bookmark of `url` still without a title gets what was found, outside the undo history. */
function fill(tr: Transaction, url: string, meta: BookmarkMetadata) {
  const clean = (value: unknown, link = false) => {
    if (typeof value !== "string" || !value.trim()) return null;
    return link ? (parseEmbedURL(value)?.href ?? null) : value.trim();
  };
  tr.doc.descendants((node, pos) => {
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
}
