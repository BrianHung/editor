import {
  attrsReader,
  type Command,
  type Extension,
  mode,
  transactionListener,
  union,
  ViewPlugin,
  isInCode,
  changedRanges,
  changedNodes,
} from "@editor-components/core";
import type { AttributeSpec, Node, NodeSpec, NodeType } from "prosemirror-model";
import { type EditorState, NodeSelection, TextSelection, Plugin, type PluginView } from "prosemirror-state";
import { InputRule } from "prosemirror-inputrules";
import { isRemoteTransaction } from "@editor-components/core/binding";
import { link, type PasteLinkChoice } from "@editor-components/extensions/link";
import type { EditorView } from "prosemirror-view";

/** A mention's optional attributes, each written to HTML as `data-<name>` when set. */
export const OPTIONAL = ["icon", "identifier", "status", "url", "date", "end", "timeZone", "format"] as const;

/** The `data-*` attribute an optional attribute is written as: `timeZone` is `data-time-zone`. */
export const dataAttr = (name: string): string => `data-${name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`;

/**
 * The mention node type, when a mention can take the place of `from`–`to`: both in one textblock
 * that takes mentions and isn't code. Null otherwise, or in a schema without mentions.
 */
export function mentionTypeFor(state: EditorState, from: number, to = from): NodeType | null {
  const type = state.schema.nodes.mention;
  const $from = state.doc.resolve(from);
  const $to = state.doc.resolve(to);
  if (!type || !$from.sameParent($to) || isInCode($from)) return null;
  return $from.parent.canReplaceWith($from.index(), $to.indexAfter(), type) ? type : null;
}

const optional = { default: null, validate: "string|null" } as const satisfies AttributeSpec;

const mentionAttrs = {
  id: { validate: "string" },
  kind: { default: "person", validate: "string" },
  label: { default: "", validate: "string" },
  icon: optional,
  identifier: optional,
  status: optional,
  url: optional,
  date: optional,
  end: optional,
  timeZone: optional,
  format: optional,
} as const satisfies Record<"id" | "kind" | "label" | (typeof OPTIONAL)[number], AttributeSpec>;

export const mentionAttrsOf: (node: Node) => ResolvedMentionAttrs = attrsReader(mentionAttrs);

/**
 * What a mention points at: an id in your app, what kind of thing it is, and the text it shows. The
 * kind is any string: a person, a page, an issue, a channel, or a kind of your own.
 */
export interface MentionAttrs {
  id: string;
  /** `"person"` (the default), `"group"`, `"page"`, `"issue"`, `"project"`, `"channel"`, `"date"`, `"link"` (a web page), or a kind of your own. */
  kind?: "person" | "group" | "page" | "issue" | "project" | "channel" | "date" | "link" | (string & {}) | undefined;
  label: string;
  /** An emoji, or a picture's URL, shown before the label. */
  icon?: string | null | undefined;
  /** A short reference shown before the label, such as an issue's `ENG-123`. */
  identifier?: string | null | undefined;
  /** A state for styling, such as an issue's `"done"`. Not shown as text. */
  status?: string | null | undefined;
  /** Where the mentioned thing lives. */
  url?: string | null | undefined;
  /** A date mention's day or time, as ISO 8601 (`2026-12-10`, `2026-12-10T15:00-08:00`), which it shows relative to today. */
  date?: string | null | undefined;
  /** The end of a date mention's range, of the same kind as `date`. */
  end?: string | null | undefined;
  /** The time zone a date mention's times are shown in (`"Asia/Tokyo"`); null for the reader's. */
  timeZone?: string | null | undefined;
  /** How a date mention writes its days (`DateFormat`); null for relative to today. */
  format?: string | null | undefined;
}

/** A mention's attributes as its node holds them: each set, null where an optional one isn't. */
export type ResolvedMentionAttrs = { readonly [K in keyof MentionAttrs]-?: Exclude<MentionAttrs[K], undefined> };

/** How a kind of mention reads as plain text: `prefix` comes before its label. */
export interface MentionKind {
  prefix: string;
}

export const defaultMentionKinds: Record<string, MentionKind> = {
  person: { prefix: "@" },
  group: { prefix: "@" },
  date: { prefix: "@" },
  channel: { prefix: "#" },
  page: { prefix: "" },
  issue: { prefix: "" },
  project: { prefix: "" },
  link: { prefix: "" },
};

/** The words a mention shows: its label, or its `url` while it has none (a page's title not yet known). */
export const mentionLabel = (attrs: MentionAttrs): string => attrs.label || attrs.url || "";

/** What a mention of `kind` starts with (`@`), or nothing for a kind `kinds` doesn't have. */
const prefixOf = (kinds: Record<string, MentionKind>, kind: string) => (Object.hasOwn(kinds, kind) ? (kinds[kind]?.prefix ?? "") : "");

/**
 * A mention's plain text: its kind's prefix, its identifier if it has one, and its label, or its
 * `url` without one (`@Ada`, `#general`, `ENG-123 Menus open at the caret`).
 */
export function mentionText(attrs: MentionAttrs, kinds: Record<string, MentionKind> = defaultMentionKinds): string {
  return `${prefixOf(kinds, attrs.kind ?? "person")}${attrs.identifier ? `${attrs.identifier} ` : ""}${mentionLabel(attrs)}`;
}

/** Options for `mentionSpec`. */
export interface MentionSpecOptions {
  /** How each kind reads as plain text. Defaults to `defaultMentionKinds`. */
  kinds?: Record<string, MentionKind> | undefined;
  /** Whether a mention can be the selected node. Default true. */
  selectable?: boolean | undefined;
}

/** A mention's attributes as its HTML has them, which `toDOM` and the React view both write so a copy keeps them. */
export function mentionDOMAttrs(node: Node): Record<string, string> {
  const mention = mentionAttrsOf(node);
  const attrs: Record<string, string> = { "data-node": "mention", "data-kind": mention.kind, "data-id": mention.id };
  for (const name of OPTIONAL) {
    const value = mention[name];
    if (value !== null) attrs[dataAttr(name)] = value;
  }
  // No label of its own: what shows (a link's address) isn't one, so the HTML says it is empty.
  if (!mention.label) attrs["data-label"] = "";
  return attrs;
}

export function mentionSpec({ kinds = defaultMentionKinds, selectable = true }: MentionSpecOptions = {}): NodeSpec {
  const text = (attrs: MentionAttrs) => mentionText(attrs, kinds);
  return {
    group: "inline",
    inline: true,
    atom: true,
    selectable,
    attrs: mentionAttrs,
    parseDOM: [
      {
        tag: "span[data-node=mention]",
        getAttrs: (dom) => {
          const id = dom.getAttribute("data-id");
          if (id === null) return false;
          const kind = dom.getAttribute("data-kind") || "person";
          const optional = Object.fromEntries(OPTIONAL.map((name) => [name, dom.getAttribute(dataAttr(name))]));
          const before = `${prefixOf(kinds, kind)}${optional.identifier ? `${optional.identifier} ` : ""}`;
          const shown = dom.querySelector("[data-slot=mention-label]")?.textContent ?? dom.textContent ?? "";
          // A label given as an attribute is the label; one shown in place of none (a link's address) says so.
          const label = dom.getAttribute("data-label") ?? (before && shown.startsWith(before) ? shown.slice(before.length) : shown);
          return { id, kind, label, ...optional };
        },
      },
    ],
    toDOM: (node) => {
      const attrs = mentionDOMAttrs(node);
      // The label in its own `[data-slot=mention-label]`, as `MentionView` draws it, for a hover card to read without the prefix.
      const mention = mentionAttrsOf(node);
      const label = mentionLabel(mention);
      const before = text(mention).slice(0, -label.length || undefined);
      const labelled = ["span", { "data-slot": "mention-label" }, label];
      return before ? ["span", attrs, before, labelled] : ["span", attrs, labelled];
    },
    leafText: (node) => text(mentionAttrsOf(node)),
  };
}

export const insertMention =
  (attrs: MentionAttrs, range?: { from: number; to: number }): Command =>
  (state, dispatch) => {
    const { from, to } = range ?? state.selection;
    const type = mentionTypeFor(state, from, to);
    if (!type) return false;
    if (!dispatch) return true;
    const tr = state.tr.replaceWith(from, to, type.create(attrs));
    const after = tr.mapping.map(to);
    // One space after it, unless the text already has one.
    if (!tr.doc.resolve(after).nodeAfter?.text?.startsWith(" ")) tr.insertText(" ", after);
    tr.setSelection(TextSelection.create(tr.doc, after + 1));
    dispatch(tr.scrollIntoView());
    return true;
  };

/** The mention just before the cursor, if there is one. */
const mentionBefore = (state: EditorState) => {
  const { selection } = state;
  const before = selection.empty ? selection.$from.nodeBefore : null;
  return before?.type.name === "mention" ? before : null;
};

/** Backspace just after a mention selects it, so the next Backspace deletes it. */
export const selectMentionBefore: Command = (state, dispatch) => {
  const before = mentionBefore(state);
  if (!before) return false;
  const { selection } = state;
  if (dispatch) dispatch(state.tr.setSelection(NodeSelection.create(state.doc, selection.from - before.nodeSize)));
  return true;
};

/** Backspace just after a mention deletes it whole, in one press. */
export const deleteMentionBefore: Command = (state, dispatch) => {
  const before = mentionBefore(state);
  if (!before) return false;
  const { selection } = state;
  if (dispatch) dispatch(state.tr.delete(selection.from - before.nodeSize, selection.from).scrollIntoView());
  return true;
};

export const unmentionBackward: Command = (state, dispatch) => {
  const before = mentionBefore(state);
  if (!before) return false;
  const { selection } = state;
  if (dispatch) {
    const from = selection.from - before.nodeSize;
    // Less a character, not a UTF-16 unit: an emoji's two halves go together.
    const text = [...(before.type.spec.leafText?.(before) ?? mentionAttrsOf(before).label)].slice(0, -1).join("");
    const tr = state.tr.delete(from, selection.from);
    // With the mention's marks, so a bold one stays bold rather than taking the text before it's.
    if (text) tr.insert(from, state.schema.text(text, before.marks));
    dispatch(tr.scrollIntoView());
  }
  return true;
};

/** Find the page a typed title names, as its mention (whose `kind` is always `"page"`), or `null` to leave the text as it is. */
export type PageResolver = (title: string) => MentionAttrs | null;

/** `[[Title]]` becomes a mention of the page `resolve` finds for it, outside code. */
export const pageLinkRule = (resolve: PageResolver) =>
  new InputRule(
    /\[\[([^[\]\n]+)\]\]$/,
    (state, match, start, end) => {
      const type = mentionTypeFor(state, start, end);
      const title = match[1]?.trim();
      if (!type || !title) return null;
      const page = resolve(title);
      // The rule fires on the last `]`, which isn't in the document yet; `end` is where it would go.
      return page ? state.tr.replaceWith(start, end, type.create({ ...page, kind: "page" })) : null;
    },
    { inCodeMark: false },
  );

/** What a page says about itself, for a mention of it: its title, and its site's icon. */
export interface LinkMetadata {
  title: string;
  /** The site's icon (its favicon), as an `https:` address. */
  icon?: string | null | undefined;
}

/**
 * Looks up a page's title and icon for a mention of it: your server reading its `<title>` and
 * `<link rel="icon">`, or a service. Null, an empty title or a failure leaves the mention showing its
 * address. The editor never fetches anything itself.
 */
export type LinkResolver = (url: string, signal: AbortSignal) => LinkMetadata | null | Promise<LinkMetadata | null>;

/** Whether a node is a mention of a web page. */
const isLinkMention = (node: Node | null | undefined): node is Node => node?.type.name === "mention" && mentionAttrsOf(node).kind === "link";

/**
 * A mention of a web page: `kind: "link"`, the address as its `url` and id, and no label until
 * `resolveLink` gives it the page's title. Until then it shows the address's host, and reads as the
 * address in plain text. Null for an address that isn't a web one.
 */
export const linkMention = (url: string): MentionAttrs | null =>
  /^https?:\/\//i.test(url) && link.isSafeURL(url) ? { id: url, kind: "link", label: "", url } : null;

/** The paste menu's "Mention": the pasted link becomes a mention of its page, the cursor after it. */
export const linkMentionChoice: PasteLinkChoice = {
  kind: "mention",
  command: (link) => (state, dispatch) => {
    const type = mentionTypeFor(state, link.from, link.to);
    const attrs = linkMention(link.url);
    if (!type || !attrs) return false;
    if (dispatch) {
      const tr = state.tr.replaceWith(link.from, link.to, type.create(attrs));
      dispatch(tr.setSelection(TextSelection.create(tr.doc, link.from + 1)).scrollIntoView());
    }
    return true;
  },
};

/** The host a link mention shows until its title comes: `prosemirror.net`. */
export function linkHost(url: string): string {
  return URL.canParse(url) ? new URL(url).host || url : url;
}

/** Every mention of a page in the ranges still without a title, once each. */
function waiting(doc: Node, ranges: readonly { from: number; to: number }[]): string[] {
  const urls = new Set<string>();
  for (const { node } of changedNodes(doc, ranges, isLinkMention)) {
    const { label, url } = mentionAttrsOf(node);
    if (!label && url) urls.add(url);
  }
  return [...urls];
}

/** An icon kept only as an `https:` address. */
const iconOf = (icon: unknown) => (typeof icon === "string" && /^https:\/\//i.test(icon.trim()) && link.isSafeURL(icon.trim()) ? icon.trim() : null);

/**
 * Every mention of `url` still without a title gets the page's, or its address when there is none,
 * outside the undo history, so undo takes the mention back rather than its title.
 */
function fill(view: EditorView, url: string, meta: LinkMetadata | null) {
  const tr = view.state.tr;
  const title = typeof meta?.title === "string" ? meta.title.trim() : "";
  view.state.doc.descendants((node, pos) => {
    if (isLinkMention(node) && mentionAttrsOf(node).url === url && !mentionAttrsOf(node).label) {
      tr.setNodeMarkup(pos, undefined, { ...node.attrs, label: title || url, icon: title ? iconOf(meta?.icon) : null });
    }
  });
  // The page's title isn't the reader's edit, as a bookmark's card isn't.
  if (tr.docChanged) view.dispatch(mode.markBookkeeping(tr));
}

/** What one editor asked `resolveLink`, by address, and what aborts its lookups when it goes. */
class Lookups implements PluginView {
  private readonly asked = new Map<string, Promise<LinkMetadata | null>>();
  private readonly controller = new AbortController();

  constructor(
    private readonly view: EditorView,
    private readonly resolveLink: LinkResolver,
  ) {
    // A document saved before a title came: those it opens with.
    this.look(waiting(view.state.doc, [{ from: 0, to: view.state.doc.content.size }]));
  }

  /** Fill in the mentions of `urls`, each asked about once. */
  look(urls: Iterable<string>) {
    const { view, asked, controller } = this;
    for (const url of urls) {
      let answer = asked.get(url);
      if (!answer) {
        // A lookup that fails is a page without a title: the mention goes on showing the address's host.
        answer = (async () => this.resolveLink(url, controller.signal))().catch(() => null);
        asked.set(url, answer);
      }
      answer.then((meta) => !view.isDestroyed && !controller.signal.aborted && fill(view, url, meta));
    }
  }

  destroy() {
    this.controller.abort();
  }
}

/**
 * Gives mentions of pages put in here their title and icon, asking `resolveLink` once per address
 * (again for one put back by undo, from what it said before), and for those the document opens
 * with. Only the peer that put a mention in looks it up; the others get its title with the edit.
 * Each transaction is heard of once, after the view draws it, so nothing is
 * counted or dropped however many mentions a paste brings.
 */
export function linkLookups(resolveLink: LinkResolver): Extension {
  const lookups = ViewPlugin.define((view) => new Lookups(view, resolveLink), { name: "linkLookups" });
  return union(
    lookups,
    // What this editor's own transactions wrote, never another peer's. Across an untracked update, whose changes
    // are unknown, every mention still without a title.
    transactionListener.of(({ view, transactions, state, untracked }) => {
      const ranges = untracked ? [{ from: 0, to: state.doc.content.size }] : changedRanges(transactions, (tr) => !isRemoteTransaction(tr, state));
      if (ranges.length) lookups.get(view)?.look(waiting(state.doc, ranges));
    }),
  );
}

/** Where the text can't be edited, a click on a mention of a page opens it in a new tab, as a link does. */
export const openLinkMentions = () =>
  new Plugin({
    props: {
      handleClickOn(view, _pos, node, _nodePos, event, direct) {
        const url = isLinkMention(node) ? mentionAttrsOf(node).url : null;
        if (mode.isEditable(view.state) || !direct || event.button !== 0 || !url || !link.isSafeURL(url)) return false;
        view.dom.ownerDocument.defaultView?.open(url, "_blank", "noopener,noreferrer");
        return true;
      },
    },
  });
