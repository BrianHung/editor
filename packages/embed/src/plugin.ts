import {
  addEffects,
  allowDocChange,
  changedMapping,
  changedRanges,
  defineEffect,
  effectValues,
  facetValue,
  isRemoteTransaction,
  ViewPlugin,
} from "@editor-components/core";
import type { PastedLink } from "@editor-components/extensions/link";
import type { Node } from "prosemirror-model";
import { type Command, type EditorState, Plugin, PluginKey, type PluginView, TextSelection, type Transaction } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { bookmarkPicture, embedProviders, genericProvider, parseEmbedURL, resolveEmbed } from "./providers";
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

/** A media paste handler that embeds a link pasted alone on an empty line, with `toEmbed`. */
export function pasteEmbedLink(toEmbed: (link: PastedLink) => Command): (view: EditorView, url: string) => boolean {
  return (view, text) => {
    const url = lonePastedURL(text);
    if (!url) return false;
    const from = view.state.selection.from;
    const link: PastedLink = { from, to: from + text.length, url: url.href };
    const providers = facetValue(view.state, embedProviders).filter((p) => p.name !== genericProvider.name);
    if (!resolveEmbed(url.href, providers)) return false;
    // The link goes in first, so undo gives it back as text.
    view.dispatch(insertLink(view.state, text));
    toEmbed(link)(view.state, view.dispatch);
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

/** The bookmark links put in here without a card that are being looked up. */
interface Lookups {
  readonly pending: ReadonlySet<string>;
}
const bookmarkLookups = new PluginKey<Lookups>("embed-bookmarks");

/** A link's lookup settled, with a card or without one. */
const bookmarkSettled = defineEffect<string>();

/** Whether `fetchBookmark` is still looking up `url` for a bookmark put in here. */
export function isBookmarkPending(state: EditorState, url: string): boolean {
  return bookmarkLookups.getState(state)?.pending.has(url) ?? false;
}

/** Bookmark cards filled in by `fetchBookmark`. */
export function embedPlugins({ fetchBookmark }: { fetchBookmark: FetchBookmark | undefined }): Plugin[] {
  return fetchBookmark ? [bookmarkPlugin(fetchBookmark)] : [];
}

/** Each bookmark plugin's `fetchBookmark`, read by the one view of them all as the state holds it. */
const fetchers = new WeakMap<Plugin, FetchBookmark>();

/**
 * The lookups, made once for every `defineEmbed`: kept through a reconfigure (a mode change, a
 * menu's keys, a new `defineEmbed` in a compartment), so a lookup under way goes on.
 */
const lookupViews = new ViewPlugin((): PluginView => {
  const controller = new AbortController();
  return {
    update(view, prevState) {
      const before = bookmarkLookups.getState(prevState)?.pending;
      const now = bookmarkLookups.getState(view.state)?.pending;
      if (!now || now === before) return;
      const plugin = bookmarkLookups.get(view.state);
      const fetchBookmark = plugin && fetchers.get(plugin);
      if (!fetchBookmark) return;
      for (const url of now) {
        if (before?.has(url)) continue;
        // Null when the lookup failed: the card stays as it was.
        const settle = (meta: BookmarkMetadata | null) => {
          if (view.isDestroyed) return;
          // The editor's own write, not the person's: every mode lets it through, and undo skips it.
          const tr = allowDocChange(view.state.tr).setMeta("addToHistory", false);
          if (meta) fill(tr, url, meta);
          view.dispatch(addEffects(tr, bookmarkSettled.of(url)));
        };
        fetchBookmark(url, controller.signal).then(
          (meta) => settle(meta ?? {}),
          () => settle(null),
        );
      }
    },
    destroy: () => controller.abort(),
  };
});

/**
 * The plugin that fills in the cards of bookmarks put in or edited here without a title, one lookup
 * of a link at a time. A link found to have no card gets an empty title, so it isn't asked again; a
 * lookup that failed leaves the title out, to be asked again by the next bookmark of it put in.
 */
function bookmarkPlugin(fetchBookmark: FetchBookmark) {
  const plugin = new Plugin<Lookups>({
    key: bookmarkLookups,
    state: {
      init: () => ({ pending: new Set() }),
      apply(tr, lookups, _old, state) {
        let { pending } = lookups;
        const settled = effectValues(tr, bookmarkSettled);
        if (settled.length) pending = new Set([...pending].filter((url) => !settled.includes(url)));
        if (tr.docChanged && !isRemoteTransaction(tr, state)) {
          const back = changedMapping(tr).invert();
          // A bookmark only edited (its caption typed in) keeps its link: a failed lookup isn't asked again.
          const sameLink = (node: Node, pos: number) => {
            const was = tr.before.nodeAt(back.map(pos));
            return was?.type === node.type && was.attrs.url === node.attrs.url;
          };
          const urls = new Set(
            nodesIn(tr.doc, changedRanges([tr]), "bookmark")
              .filter(({ node, pos }) => !sameLink(node, pos))
              .map(({ node }) => bookmarkAttrsOf(node))
              .filter(({ url, title }) => url && title === null && !pending.has(url))
              .map(({ url }) => url),
          );
          if (urls.size) pending = new Set([...pending, ...urls]);
        }
        return pending === lookups.pending ? lookups : { pending };
      },
    },
    view: lookupViews.view,
  });
  fetchers.set(plugin, fetchBookmark);
  return plugin;
}

/** Every bookmark of `url` still without a title gets what was found, outside the undo history. */
function fill(tr: Transaction, url: string, meta: BookmarkMetadata) {
  const clean = (value: unknown) => (typeof value === "string" && value.trim() ? value.trim() : null);
  // A picture's path, as a page's `og:image` often is, resolved against the bookmark's page.
  const picture = (value: unknown) => (typeof value === "string" ? bookmarkPicture(value, url) : null);
  tr.doc.descendants((node, pos) => {
    if (node.type.name === "bookmark" && node.attrs.url === url && node.attrs.title === null) {
      tr.setNodeMarkup(pos, undefined, {
        ...node.attrs,
        title: clean(meta.title) ?? "",
        description: clean(meta.description),
        image: picture(meta.image),
        icon: picture(meta.icon),
      });
    }
    return node.isBlock && !node.isTextblock;
  });
}
