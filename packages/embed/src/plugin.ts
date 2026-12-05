import type { Node } from "prosemirror-model";
import { type EditorState, NodeSelection, Plugin, PluginKey, TextSelection, type Transaction } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { type EmbedProvider, parseEmbedURL, resolveEmbed } from "./providers";
import type { BookmarkAttrs } from "./schema";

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
export const CAPTIONED = new Set(["embed", "bookmark"]);
export const isCaptioned = (node: Node | null | undefined): boolean => !!node && CAPTIONED.has(node.type.name);

// ── The picker: the field an empty embed (or one being replaced) takes its link in ──

type PickerMeta = { open: number } | { close: true };
const pickerKey = new PluginKey<number | null>("embed-picker");

/** The position of the embed whose picker is open, or null. */
export const embedPicker = (state: EditorState): number | null => pickerKey.getState(state) ?? null;

/** Open the picker for the embed at `pos` in `tr`. */
export const setEmbedPicker = (tr: Transaction, pos: number | null) =>
  tr.setMeta(pickerKey, (pos === null ? { close: true } : { open: pos }) satisfies PickerMeta);

const pickerPlugin = () =>
  new Plugin<number | null>({
    key: pickerKey,
    state: {
      init: () => null,
      apply(tr, pos, _old, state) {
        const meta = tr.getMeta(pickerKey) as PickerMeta | undefined;
        if (meta) return "open" in meta ? meta.open : null;
        if (pos === null) return null;
        const mapped = tr.mapping.mapResult(pos);
        if (mapped.deleted || state.doc.nodeAt(mapped.pos)?.type.name !== "embed") return null;
        // It stays open while its embed is selected; a click or key elsewhere closes it.
        const { selection } = state;
        if (tr.selectionSet && !(selection instanceof NodeSelection && selection.from === mapped.pos)) return null;
        return mapped.pos;
      },
    },
  });

// ── A link just pasted on an empty line, for a menu to offer it as an embed or a bookmark ──

/** A link pasted on a line of its own, still as it was pasted. */
export interface PastedLink {
  from: number;
  to: number;
  url: string;
}

const pastedKey = new PluginKey<PastedLink | null>("embed-pasted");

/**
 * The link just pasted on an empty line, until anything else changes: what a "Paste as" menu
 * offers to turn into an embed or a bookmark (`pasteAs`).
 */
export const pastedLink = (state: EditorState): PastedLink | null => pastedKey.getState(state) ?? null;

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

/** Whether the cursor is on an empty line that a block could stand in place of. */
export function onEmptyLine(state: EditorState): boolean {
  const { $from, empty } = state.selection;
  return empty && $from.depth > 0 && $from.parent.isTextblock && !$from.parent.type.spec.code && $from.parent.content.size === 0 && !isCaptioned($from.parent);
}

// ── The plugin ──

interface Options {
  providers: readonly EmbedProvider[];
  paste: EmbedPaste;
  fetchBookmark: FetchBookmark | undefined;
  /** Makes the embed for a pasted link, for `paste: "embed"`. */
  toEmbed: (state: EditorState, link: PastedLink) => Transaction | null;
}

/** Ranges of the final document that the transactions wrote. */
function changedRanges(trs: readonly Transaction[]): { from: number; to: number }[] {
  let ranges: { from: number; to: number }[] = [];
  for (const tr of trs)
    for (const map of tr.mapping.maps) {
      ranges = ranges.map(({ from, to }) => ({ from: map.map(from, -1), to: map.map(to, 1) }));
      map.forEach((_a, _b, from, to) => {
        ranges.push({ from, to });
      });
    }
  return ranges;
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

const bookmarkLookups = new PluginKey("embed-bookmarks");

/**
 * Embeds and bookmarks: the picker's state, links pasted on empty lines, embeds kept in step with
 * the providers (an embed pasted from elsewhere frames only what a provider takes), and bookmark
 * cards filled in by `fetchBookmark`.
 */
export function embedPlugins(options: Options): Plugin[] {
  const pasted = new Plugin<PastedLink | null>({
    key: pastedKey,
    state: {
      init: () => null,
      apply(tr, link) {
        const meta = tr.getMeta(pastedKey) as PastedLink | undefined;
        if (meta) return meta;
        // Typing, a click or another paste: it is just a link now.
        return link && (tr.docChanged || tr.selectionSet) ? null : link;
      },
    },
    props: {
      handlePaste(view, event) {
        if (options.paste === "link") return false;
        const text = event.clipboardData?.getData("text/plain")?.trim() ?? "";
        const url = lonePastedURL(text);
        if (!url || !onEmptyLine(view.state)) return false;
        const href = text;
        const from = view.state.selection.from;
        const link: PastedLink = { from, to: from + href.length, url: url.href };
        if (options.paste === "embed") {
          if (
            !resolveEmbed(
              url.href,
              options.providers.filter((p) => p.name !== "iframe"),
            )
          )
            return false;
          // The link goes in first, so undo gives it back as text.
          view.dispatch(insertLink(view.state, href));
          const tr = options.toEmbed(view.state, link);
          if (tr) view.dispatch(tr);
          return true;
        }
        view.dispatch(insertLink(view.state, href).setMeta(pastedKey, link));
        return true;
      },
    },
  });

  const normalize: Plugin = new Plugin({
    appendTransaction(trs, _before, state) {
      if (!trs.some((tr) => tr.docChanged) || trs.some((tr) => tr.getMeta(normalize))) return null;
      const ranges = changedRanges(trs);
      let tr: Transaction | null = null;
      for (const { node, pos } of nodesIn(state.doc, ranges, "embed")) {
        if (!node.attrs.url) continue;
        // The frame is always what a provider makes of the link now: never an address from elsewhere.
        const resolved = resolveEmbed(node.attrs.url, options.providers);
        const want = { src: resolved?.src ?? "", provider: resolved?.provider.name ?? null, aspect: resolved?.aspectRatio ?? null };
        if (want.src === node.attrs.src && want.provider === node.attrs.provider && want.aspect === node.attrs.aspect) continue;
        tr ??= state.tr;
        tr.setNodeMarkup(pos, undefined, { ...node.attrs, ...want });
      }
      return tr?.setMeta(normalize, true).setMeta("addToHistory", false) ?? null;
    },
  });

  const plugins = [pickerPlugin(), pasted, normalize];
  const { fetchBookmark } = options;
  if (fetchBookmark) plugins.push(bookmarkPlugin(fetchBookmark));
  return plugins;
}

/** Fills in bookmark cards without a title, asking `fetchBookmark` once per link. */
function bookmarkPlugin(fetchBookmark: FetchBookmark) {
  return new Plugin<null>({
    key: bookmarkLookups,
    view(view) {
      const asked = new Set<string>();
      const controller = new AbortController();
      const look = (doc: Node, ranges: { from: number; to: number }[]) => {
        for (const { node } of nodesIn(doc, ranges, "bookmark")) {
          const url = node.attrs.url as string;
          if (!url || node.attrs.title !== null || asked.has(url)) continue;
          asked.add(url);
          fetchBookmark(url, controller.signal).then(
            (meta) => meta && !view.isDestroyed && fill(view, url, meta),
            () => {},
          );
        }
      };
      look(view.state.doc, [{ from: 0, to: view.state.doc.content.size }]);
      return {
        update(view, prev) {
          if (view.state.doc !== prev.doc) look(view.state.doc, [{ from: 0, to: view.state.doc.content.size }]);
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
