import {
  nodeParts,
  nodeSpecs,
  plugin,
  Prec,
  type Command,
  StateEffect,
  mode,
  ViewPlugin,
  editorError,
  changedMapping,
  changedRanges,
  mapPos,
  changedNodes,
  type Extension,
} from "@editor-components/core";
import { blockType } from "@editor-components/extensions/block-types";
import { blockWidth } from "@editor-components/extensions/block-width";
import { link, type PastedLink } from "@editor-components/extensions/link";
import { mediaBlock } from "@editor-components/media";
import {
  type EmbedProvider,
  embedProvider,
  genericProvider,
  bookmarkSpec,
  embedSpec,
  embedSerializer,
  parseEmbedURL,
  type ResolvedEmbed,
  resolveEmbed,
  type EmbedAttrs,
  type EmbedBlockAttrs,
  linkedURLOf,
  bookmarkPicture,
  bookmarkAttrsOf,
  embedAttrsOf,
} from "./schema";
import { history } from "@editor-components/extensions/history";
import type { Attrs, NodeType, Node } from "prosemirror-model";
import { type EditorState, NodeSelection, type Transaction, Plugin, PluginKey, type PluginView, TextSelection } from "prosemirror-state";
import { markdownRule, leafContainer, tokenAttrs, writeContainer } from "@editor-components/markdown/rules";
import { isRemoteTransaction } from "@editor-components/core/binding";
import type { EditorView } from "prosemirror-view";

/** What a page says about itself, for a bookmark's card. Any of it may be missing. */
export interface BookmarkMetadata {
  title?: string | null | undefined;
  description?: string | null | undefined;
  /** The page's picture (`og:image`), as an address, which may be relative to the page. */
  image?: string | null | undefined;
  /** The site's icon, as an address, which may be relative to the page. */
  icon?: string | null | undefined;
}

/**
 * Looks up a page's title, description, picture and icon: your server reading its `<meta>` tags,
 * or a service. The editor never fetches anything itself.
 */
export type BookmarkFetcher = (url: string, signal: AbortSignal) => Promise<BookmarkMetadata | null>;

/** What a supported link pasted on an empty line becomes: see `EmbedOptions.paste`. */
type EmbedPaste = "menu" | "embed" | "link";

/** The block types whose caption is their content: embeds and bookmarks. */
const CAPTIONED = new Set(["embed", "bookmark"]);
const isCaptioned = (node: Node | null | undefined): boolean => !!node && CAPTIONED.has(node.type.name);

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
function pasteEmbedLink(toEmbed: (link: PastedLink) => Command): (view: EditorView, url: string) => boolean {
  return (view, text) => {
    const url = lonePastedURL(text);
    if (!url) return false;
    const from = view.state.selection.from;
    const link: PastedLink = { from, to: from + text.length, url: url.href };
    const providers = embedProvider.get(view.state).filter((p) => p.name !== genericProvider.name);
    if (!resolveEmbed(url.href, providers)) return false;
    // The link goes in first, so undo gives it back as text.
    view.dispatch(insertLink(view.state, text));
    toEmbed(link)(view.state, view.dispatch);
    return true;
  };
}

/** The bookmark links put in here without a card that are being looked up. */
interface Lookups {
  readonly pending: ReadonlySet<string>;
}
const bookmarkLookups = new PluginKey<Lookups>("embed-bookmarks");

/** A link's lookup settled, with a card or without one. */
const bookmarkSettled = StateEffect.define<string>({ name: "bookmarkSettled" });

/** Whether `fetchBookmark` is still looking up `url` for a bookmark put in here. */
export function isBookmarkPending(state: EditorState, url: string): boolean {
  return bookmarkLookups.getState(state)?.pending.has(url) ?? false;
}

/** Bookmark cards filled in by `fetchBookmark`. */
function embedPlugins({ fetchBookmark }: { fetchBookmark: BookmarkFetcher | undefined }): Plugin[] {
  return fetchBookmark ? [bookmarkPlugin(fetchBookmark)] : [];
}

/** Each bookmark plugin's `fetchBookmark`, read by the one view of them all as the state holds it. */
const fetchers = new WeakMap<Plugin, BookmarkFetcher>();

/**
 * The lookups, made once for every `embed`: kept through a reconfigure (a mode change, a
 * menu's keys, a new `embed` in a compartment), so a lookup under way goes on.
 */
const lookupViews = ViewPlugin.define(
  (): PluginView => {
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
            // The editor's own write, not the person's.
            const tr = mode.markBookkeeping(view.state.tr);
            if (meta) fill(tr, url, meta);
            view.dispatch(StateEffect.add(tr, bookmarkSettled.of(url)));
          };
          fetchBookmark(url, controller.signal).then(
            (meta) => settle(meta ?? {}),
            // A page that can't be read is a link with no card, as one with no metadata is.
            () => settle(null),
          );
        }
      },
      destroy: () => controller.abort(),
    };
  },
  { name: "lookupViews" },
);

/**
 * The plugin that fills in the cards of bookmarks put in or edited here without a title, one lookup
 * of a link at a time. A link found to have no card gets an empty title, so it isn't asked again; a
 * lookup that failed leaves the title out, to be asked again by the next bookmark of it put in.
 */
function bookmarkPlugin(fetchBookmark: BookmarkFetcher) {
  const plugin = new Plugin<Lookups>({
    key: bookmarkLookups,
    state: {
      init: () => ({ pending: new Set() }),
      apply(tr, lookups, _old, state) {
        let { pending } = lookups;
        const settled = StateEffect.valuesOf(tr, bookmarkSettled);
        if (settled.length) pending = new Set([...pending].filter((url) => !settled.includes(url)));
        if (tr.docChanged && !isRemoteTransaction(tr, state)) {
          const back = changedMapping(tr).invert();
          // A bookmark only edited (its caption typed in) keeps its link: a failed lookup isn't asked again.
          // One put in just before a bookmark of the same link maps onto it, but nothing was there before it.
          const sameLink = (node: Node, pos: number) => {
            const was = mapPos(pos, back);
            const old = was === undefined ? null : tr.before.nodeAt(was);
            return old?.type === node.type && linkedURLOf(old) === linkedURLOf(node);
          };
          const urls = new Set(
            changedNodes(tr.doc, changedRanges([tr]), (node) => node.type.name === "bookmark")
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
    if (node.type.name === "bookmark" && bookmarkAttrsOf(node).url === url && bookmarkAttrsOf(node).title === null) {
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

/** The link's frame, from the editor's providers; null when none takes it. */
export const resolveIn = (state: EditorState, url: string): ResolvedEmbed | null => resolveEmbed(url, embedProvider.get(state));

/** An embed's attributes for a resolved link: a new frame starts at its provider's size and shape. */
const frameAttrs = (resolved: ResolvedEmbed): Partial<EmbedAttrs> => ({ url: resolved.url, aspectRatio: resolved.aspectRatio, height: null });

/** A command that inserts an embed of `url`, if a provider takes it, and selects it. */
const insertEmbed =
  (url: string): Command =>
  (state, dispatch) => {
    const resolved = resolveIn(state, url);
    return !!resolved && mediaBlock.insert("embed", frameAttrs(resolved))(state, dispatch);
  };

/** A command that inserts a bookmark of `url` and selects it. */
const insertBookmark =
  (url: string): Command =>
  (state, dispatch) => {
    const href = parseEmbedURL(url)?.href;
    return !!href && mediaBlock.insert("bookmark", { url: href })(state, dispatch);
  };

/** A command that sets an embed's or bookmark's attributes, other than its `url`. */
const setEmbedAttrs =
  (attrs: Partial<EmbedBlockAttrs>, pos?: number): Command =>
  (state, dispatch) => {
    const at = pos ?? (state.selection instanceof NodeSelection ? state.selection.from : -1);
    const rest = Object.fromEntries(Object.entries(attrs).filter(([name]) => name !== "url"));
    return at >= 0 && isCaptioned(state.doc.nodeAt(at)) && mediaBlock.setAttrs(rest, { pos: at })(state, dispatch);
  };

/** `tr` with the block at `pos` turned into `type` with `attrs`, its caption kept. */
function convertBlock(tr: Transaction, pos: number, type: NodeType, attrs: Attrs): Transaction {
  const node = tr.doc.nodeAt(pos);
  if (!node) throw editorError("embed/no-block", `No block at ${pos} to make into ${type.name}`, { kind: RangeError });
  const content = isCaptioned(node) ? node.content : undefined;
  return mediaBlock.place(tr, pos, pos + node.nodeSize, type.create(attrs, content));
}

/** What a pasted link can become here. */
type PasteAs = "embed" | "bookmark";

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
    dispatch?.(convertBlock(history.isolate(state.tr), $line.before(), type, resolved ? frameAttrs(resolved) : { url }).scrollIntoView());
    return true;
  };

/** A command that turns the embed or bookmark at `pos`, the selected one by default, into the other kind. */
const convertEmbed =
  (to: "embed" | "bookmark", pos?: number): Command =>
  (state, dispatch) => {
    const at = pos ?? (state.selection instanceof NodeSelection ? state.selection.from : -1);
    const node = at >= 0 ? state.doc.nodeAt(at) : null;
    const type = state.schema.nodes[to];
    const url = node && linkedURLOf(node);
    if (!node || !isCaptioned(node) || !type || node.type === type || !url) return false;
    const resolved = to === "embed" ? resolveIn(state, url) : null;
    if (to === "embed" && !resolved) return false;
    dispatch?.(convertBlock(history.isolate(state.tr), at, type, resolved ? frameAttrs(resolved) : { url }).scrollIntoView());
    return true;
  };

/**
 * The other kind a block can be shown as, for the media toolbar: an embed as a bookmark, and a
 * bookmark as an embed when a provider of its own (not the generic one) takes its link.
 */
const convertsTo =
  (to: "embed" | "bookmark") =>
  (state: EditorState, node: Node, pos: number): { type: string; command: Command } | null => {
    const command = convertEmbed(to, pos);
    if (to === "embed" && resolveIn(state, linkedURLOf(node) ?? "")?.provider.name === genericProvider.name) return null;
    return command(state) ? { type: to, command } : null;
  };

/** A link as every path into an embed takes it (`parseEmbedURL`), or "" for none or an unsafe one. */
const urlOf = (url: string | undefined) => (url ? (parseEmbedURL(url)?.href ?? "") : "");

const embedMarkdown = markdownRule.of({
  containers: { embed: true, bookmark: true },
  nodes: {
    embed: (state, node) => {
      const { url, width, height, align } = embedAttrsOf(node);
      writeContainer(state, node, "embed", { url, width, height, align: align === "center" ? null : align }, (inner) => inner.renderInline(node));
    },
    bookmark: (state, node) => {
      const { url, title, description, image, icon } = bookmarkAttrsOf(node);
      writeContainer(state, node, "bookmark", { url, title, description, image, icon }, (inner) => inner.renderInline(node));
    },
  },
  tokens: {
    container_embed: {
      block: "embed",
      getAttrs: (token) => {
        const { url, width, height, align } = tokenAttrs(token);
        return {
          url: urlOf(url),
          width: mediaBlock.parseWidth(width ?? null),
          height: mediaBlock.parseSize(height ?? null),
          align: mediaBlock.parseAlign(align ?? null),
        };
      },
    },
    container_bookmark: {
      block: "bookmark",
      getAttrs: (token) => {
        const { url, title, description, image, icon } = tokenAttrs(token);
        const page = urlOf(url);
        return { url: page, title: title ?? null, description: description ?? null, image: bookmarkPicture(image, page), icon: bookmarkPicture(icon, page) };
      },
    },
  },
  plugins: [leafContainer("embed"), leafContainer("bookmark")],
});

/** Options for `embed`. */
export interface EmbedOptions {
  /**
   * The sites whose links embed, in the order they're tried: your own, or the registry's
   * `embed-provider-*` recipes copied in. None by default, so a pasted link is offered as a bookmark
   * or a link only. `embedProviders.of` adds one from elsewhere.
   */
  providers?: readonly EmbedProvider[] | undefined;
  /** Embed any `https:` page no provider takes, in a frame that may only run scripts, keep its own site's storage and open new tabs. Off by default. */
  generic?: boolean | undefined;
  /**
   * What an `https:` link pasted on an empty line does: `"menu"` leaves it a link and offers
   * Bookmark, and Embed when a provider takes it, in the paste menu (`link.pasteChoice` from
   * `@editor-components/extensions/link`); `"embed"` embeds it at once when a provider takes it;
   * `"link"` leaves it to the text, offering neither. Undo after either turns it back into the link.
   * Image and video addresses go first (media's `mediaBlock.pasteURL`). Default `"menu"`.
   */
  paste?: EmbedPaste | undefined;
  /**
   * Looks up a bookmarked page's title, description, picture and icon, for a bookmark put in on this
   * peer. Without it, a bookmark shows its link.
   */
  fetchBookmark?: BookmarkFetcher | undefined;
}

/** A bookmark's card and what it shows, which take what `nodeAttributes` give their names wherever the bookmark is drawn. */
const bookmarkParts = nodeParts("bookmark", ["bookmark-card", "bookmark-title", "bookmark-url", "bookmark-description", "bookmark-icon", "bookmark-image"]);

/**
 * Embeds, pages from the `providers` in sandboxed frames, and bookmarks, links as cards: media
 * blocks with captions. The nodes render as plain `<figure>`s; `embed()` from `/react` draws them.
 */
export function embed({ providers: given = [], generic = false, paste = "menu", fetchBookmark }: EmbedOptions = {}): Extension {
  return [
    nodeSpecs.of({ embed: embedSpec, bookmark: bookmarkSpec }),
    // On a page, past the text column: `layout` `wide` or `full`, as tables and code blocks have.
    blockWidth({ type: "embed" }),
    mediaBlock({
      name: "embed",
      parts: ["embed-frame"],
      source: "url",
      link: (url, state) => {
        const resolved = resolveIn(state, url);
        return resolved && frameAttrs(resolved);
      },
      claimLinks: true,
      ...(paste === "embed" && {
        pasteLink: pasteEmbedLink((link) => pasteAs("embed", link)),
      }),
      provider: (state, node) => resolveIn(state, linkedURLOf(node) ?? "")?.provider.title ?? null,
      convertsTo: convertsTo("bookmark"),
    }),
    mediaBlock({ name: "bookmark", source: "url", convertsTo: convertsTo("embed") }),
    bookmarkParts,
    ...given.map((provider) => embedProvider.of(provider)),
    ...(paste === "menu"
      ? [
          link.pasteChoice.of({ kind: "bookmark", command: (link) => pasteAs("bookmark", link) }),
          link.pasteChoice.of({ kind: "embed", command: (link) => pasteAs("embed", link) }),
        ]
      : []),
    // Last of all: any link the others don't take.
    ...(generic ? [Prec.lowest(embedProvider.of(genericProvider))] : []),
    Prec.high(plugin.compute([], () => embedPlugins({ fetchBookmark }))),
    blockType.of({
      id: "embed",
      title: "Embed",
      description: "Embed a page from a link.",
      group: "media",
      keywords: ["iframe", "video", "page", "link", "frame"],
      icon: "embed",
      node: "embed",
      insert: mediaBlock.insert("embed"),
    }),
    embed.markdown,
  ];
}

/** Embeds and bookmarks as containers with their link and their caption: `:::embed{url="…"}`. */
embed.markdown = embedMarkdown;

/** A page from another site in a frame, with its caption as content: `<figure data-node="embed">`. */
embed.spec = embedSpec;

/** A link as a card, with its caption as content: `<figure data-node="bookmark">`. */
embed.bookmarkSpec = bookmarkSpec;

/**
 * `base` with embeds framed by what `providers` make of each link, for saved HTML. The schema's own
 * `toDOM` writes an embed's link and box, with no frame.
 */
embed.serializer = embedSerializer;

/** A provider that frames any `https:` page, with scripts, its own storage and popups only. */
embed.genericProvider = genericProvider;

/** A command that turns the embed or bookmark at `pos`, the selected one by default, into the other kind. */
embed.convert = convertEmbed;

/** A command that inserts a bookmark of `url` and selects it. */
embed.insertBookmark = insertBookmark;

/** A command that inserts an embed of `url`, if a provider takes it, and selects it. */
embed.insert = insertEmbed;

/** A command that sets an embed's or bookmark's attributes, other than its `url`. */
embed.setAttrs = setEmbedAttrs;
