import { changedRanges, isRemoteTransaction, isSafeURL } from "@editor-components/core";
import type { PasteLinkChoice } from "@editor-components/extensions/link";
import type { Node } from "prosemirror-model";
import { Plugin, PluginKey, TextSelection } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { type MentionAttrs, mentionAttrsOf } from "./schema";

/** What a page says about itself, for a mention of it: its title, and its site's icon. */
export interface LinkMetadata {
  title: string;
  /** The site's icon (its favicon), as an `https:` address. */
  icon?: string | null;
}

/**
 * Looks up a page's title and icon for a mention of it: your server reading its `<title>` and
 * `<link rel="icon">`, or a service. Null, an empty title or a failure leaves the mention showing its
 * address. The editor never fetches anything itself.
 */
export type ResolveLink = (url: string, signal: AbortSignal) => LinkMetadata | null | Promise<LinkMetadata | null>;

/** Whether a node is a mention of a web page. */
export const isLinkMention = (node: Node | null | undefined): node is Node => node?.type.name === "mention" && node.attrs.kind === "link";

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
    const type = state.schema.nodes.mention;
    const attrs = linkMention(link.url);
    const $from = state.doc.resolve(link.from);
    if (!type || !attrs || !$from.sameParent(state.doc.resolve(link.to)) || !$from.parent.canReplaceWith($from.index(), $from.indexAfter(), type)) return false;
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
  for (const { from, to } of ranges)
    doc.nodesBetween(Math.max(0, from - 1), Math.min(doc.content.size, to + 1), (node) => {
      const { label, url } = isLinkMention(node) ? mentionAttrsOf(node) : { label: "", url: null };
      if (!label && url) urls.add(url);
    });
  return [...urls];
}

/** Mentions of pages put in here without a title, to look up; each with a running count. */
type Lookups = readonly { serial: number; url: string }[];
const lookupsKey = new PluginKey<Lookups>("link-mentions");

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
    if (isLinkMention(node) && node.attrs.url === url && !node.attrs.label) {
      tr.setNodeMarkup(pos, undefined, { ...node.attrs, label: title || url, icon: title ? iconOf(meta?.icon) : null });
    }
  });
  if (tr.docChanged) view.dispatch(tr.setMeta("addToHistory", false));
}

/**
 * Gives mentions of pages put in here their title and icon, asking `resolveLink` once per address
 * (again for one put back by undo, from what it said before), and for those the document opens
 * with. Only the peer that put a mention in looks it up; the others get its title with the edit.
 */
export function linkMentionsPlugin(resolveLink: ResolveLink): Plugin {
  return new Plugin<Lookups>({
    key: lookupsKey,
    state: {
      init: () => [],
      apply(tr, lookups, _old, state) {
        if (!tr.docChanged || isRemoteTransaction(tr, state)) return lookups;
        let serial = lookups.at(-1)?.serial ?? 0;
        const add = waiting(tr.doc, changedRanges([tr])).map((url) => ({ serial: ++serial, url }));
        return add.length ? [...lookups, ...add].slice(-32) : lookups;
      },
    },
    view(view) {
      const asked = new Map<string, Promise<LinkMetadata | null>>();
      const controller = new AbortController();
      let seen = lookupsKey.getState(view.state)?.at(-1)?.serial ?? 0;
      const look = (url: string) => {
        let answer = asked.get(url);
        if (!answer) {
          answer = (async () => resolveLink(url, controller.signal))().catch(() => null);
          asked.set(url, answer);
        }
        answer.then((meta) => !view.isDestroyed && !controller.signal.aborted && fill(view, url, meta));
      };
      // A document saved before a title came: those it opens with.
      for (const url of waiting(view.state.doc, [{ from: 0, to: view.state.doc.content.size }])) look(url);
      return {
        update(view) {
          for (const { serial, url } of lookupsKey.getState(view.state) ?? []) {
            if (serial <= seen) continue;
            seen = serial;
            look(url);
          }
        },
        destroy: () => controller.abort(),
      };
    },
  });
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
