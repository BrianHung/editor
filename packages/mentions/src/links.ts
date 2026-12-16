import {
  skipHistory,
  allowDocChange,
  changedRanges,
  definePlugin,
  type Extension,
  isRemoteTransaction,
  pluginViewOf,
  transactionListeners,
  union,
  ViewPlugin,
} from "@editor-components/core";
import { changedNodes } from "@editor-components/extensions/changes";
import { isSafeURL } from "@editor-components/extensions/link";
import type { PasteLinkChoice } from "@editor-components/extensions/link";
import type { Node } from "prosemirror-model";
import { Plugin, type PluginView, TextSelection } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { type MentionAttrs, mentionAttrsOf, mentionTypeFor } from "./schema";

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
export type ResolveLink = (url: string, signal: AbortSignal) => LinkMetadata | null | Promise<LinkMetadata | null>;

/** Whether a node is a mention of a web page. */
export const isLinkMention = (node: Node | null | undefined): node is Node => node?.type.name === "mention" && mentionAttrsOf(node).kind === "link";

/**
 * A mention of a web page: `kind: "link"`, the address as its `url` and id, and no label until
 * `resolveLink` gives it the page's title. Until then it shows the address's host, and reads as the
 * address in plain text. Null for an address that isn't a web one.
 */
export const linkMention = (url: string): MentionAttrs | null =>
  /^https?:\/\//i.test(url) && isSafeURL(url) ? { id: url, kind: "link", label: "", url } : null;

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
  try {
    return new URL(url).host || url;
  } catch {
    return url;
  }
}

/** Every mention of a page in the ranges still without a title, once each. */
function waiting(doc: Node, ranges: { from: number; to: number }[]): string[] {
  const urls = new Set<string>();
  for (const { node } of changedNodes(doc, ranges, isLinkMention)) {
    const { label, url } = mentionAttrsOf(node);
    if (!label && url) urls.add(url);
  }
  return [...urls];
}

/** An icon kept only as an `https:` address. */
const iconOf = (icon: unknown) => (typeof icon === "string" && /^https:\/\//i.test(icon.trim()) && isSafeURL(icon.trim()) ? icon.trim() : null);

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
  // The page's title isn't the reader's edit: no mode refuses it, as a bookmark's card isn't refused.
  if (tr.docChanged) view.dispatch(skipHistory(allowDocChange(tr)));
}

/** What one editor asked `resolveLink`, by address, and what aborts its lookups when it goes. */
class Lookups implements PluginView {
  private readonly asked = new Map<string, Promise<LinkMetadata | null>>();
  private readonly controller = new AbortController();

  constructor(
    private readonly view: EditorView,
    private readonly resolveLink: ResolveLink,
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
 * Each transaction is heard of once, as CodeMirror's `updateListener` hears it, so nothing is
 * counted or dropped however many mentions a paste brings.
 */
export function defineLinkLookups(resolveLink: ResolveLink): Extension<never, never> {
  const lookups = new ViewPlugin((view) => new Lookups(view, resolveLink));
  return union(
    definePlugin(new Plugin({ view: lookups.view })),
    // What this editor's own transactions wrote, never another peer's. Across a gap, whose changes
    // are unknown, every mention still without a title.
    transactionListeners.of(({ view, transactions, state, gap }) => {
      const ranges = gap ? [{ from: 0, to: state.doc.content.size }] : changedRanges(transactions, (tr) => !isRemoteTransaction(tr, state));
      if (ranges.length) pluginViewOf(view, lookups)?.look(waiting(state.doc, ranges));
    }),
  );
}

/** Where the text can't be edited, a click on a mention of a page opens it in a new tab, as a link does. */
export const openLinkMentions = () =>
  new Plugin({
    props: {
      handleClickOn(view, _pos, node, _nodePos, event, direct) {
        const url = isLinkMention(node) ? mentionAttrsOf(node).url : null;
        if (view.editable || !direct || event.button !== 0 || !url || !isSafeURL(url)) return false;
        view.dom.ownerDocument.defaultView?.open(url, "_blank", "noopener,noreferrer");
        return true;
      },
    },
  });
