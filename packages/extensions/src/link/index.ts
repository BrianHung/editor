import { defineInputRule, defineMarks, definePlugin, union, isElement } from "@editor-components/core";
import { InputRule } from "prosemirror-inputrules";
import type { MarkType, Node } from "prosemirror-model";
import { type Command, type EditorState, Plugin } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { markType } from "../utils/schema";
import { isSafeURL } from "./url";

export { isSafeURL, type SafeURLOptions } from "./url";
export { type PasteLinkChoice, type PastedLink, pasteLinkAs, pasteLinkChoices, pasteLinkChoicesOf, pastedLinkOf } from "./paste";

const URL_PATTERN = /^(https?:\/\/|mailto:)[^\s]+$/i;

/**
 * What someone typed into a link field, as an href to keep, or null when it isn't one. Bare domains
 * get `https://` (`example.com/a` is `https://example.com/a`), an email address gets `mailto:`,
 * relative links (`/docs`, `#top`, `./a`) stay as they are, and anything `isSafeURL` refuses
 * (`javascript:`) is null.
 */
export function normalizeHref(input: string): string | null {
  const text = input.trim();
  if (!text || /\s/.test(text)) return null;
  // A host before any scheme check: `localhost:3000` and `example.com:8080` read as schemes otherwise.
  if (/^(localhost|[a-z\d-]+(\.[a-z\d-]+)*\.[a-z]{2,})(:\d+)?([/?#]|$)/i.test(text)) return `https://${text}`;
  if (/^[^@/:]+@[a-z\d-]+(\.[a-z\d-]+)*\.[a-z]{2,}$/i.test(text)) return `mailto:${text}`;
  if (/^[a-z][a-z\d+.-]*:/i.test(text)) return isSafeURL(text) ? text : null;
  if (/^(\/|#|\?|\.\.?\/)/.test(text)) return text;
  return null;
}

/** A link in the document: where it starts and ends, and where it goes. */
export interface LinkRange {
  from: number;
  to: number;
  href: string;
}

/**
 * The link around the cursor, or around the whole selection, from its first character to its
 * last; null when there is none, or the selection reaches outside it. Given a `range`, the link
 * around that instead: `linkAt(state, { from: pos, to: pos + 1 })` for the link a character is in.
 */
export function linkAt(state: EditorState, range: { from: number; to: number } = state.selection): LinkRange | null {
  const type = state.schema.marks.link;
  const { from, to } = range;
  if (from < 0 || to > state.doc.content.size) return null;
  const $from = state.doc.resolve(from);
  const $to = state.doc.resolve(to);
  if (!type || $from.parent !== $to.parent || !$from.parent.inlineContent) return null;
  return linkRuns($from.parent, $from.start(), type).find((r) => r.from <= from && to <= r.to) ?? null;
}

/** A block's runs of text carrying one link each. */
function linkRuns(parent: Node, start: number, type: MarkType): LinkRange[] {
  const runs: LinkRange[] = [];
  let pos = start;
  parent.forEach((node) => {
    const mark = type.isInSet(node.marks);
    const end = pos + node.nodeSize;
    if (mark) {
      const last = runs.at(-1);
      if (last && last.to === pos && last.href === mark.attrs.href) last.to = end;
      else runs.push({ from: pos, to: end, href: mark.attrs.href });
    }
    pos = end;
  });
  return runs;
}

/** Whether any text in the range can carry the mark: its block allows it, and no mark on it (code) excludes it. */
function canMark(state: EditorState, from: number, to: number, type: MarkType): boolean {
  let can = false;
  state.doc.nodesBetween(from, to, (node, _pos, parent) => {
    if (can) return false;
    if (node.isInline && parent?.type.allowsMarkType(type)) can = node.marks.every((mark) => mark.type === type || !mark.type.excludes(type));
    return true;
  });
  return can;
}

/** What `setLink` acts on: the whole link around the cursor or selection, or else the selected text. */
const linkTarget = (state: EditorState) => linkAt(state) ?? (state.selection.empty ? null : state.selection);

/** Options for `setLink`. */
export interface SetLinkOptions {
  /** The link's title, shown as a tooltip. Default the title the link already has, or none. */
  title?: string | null;
}

/**
 * Link the selected text, or point the link around the cursor or selection somewhere else, all of
 * it from its first character to its last, as one undo step. Refuses
 * hrefs `isSafeURL` refuses (pass typed text through `normalizeHref` first), a bare cursor outside
 * a link, and text that can't carry a link (code).
 */
export const setLink =
  (href: string, { title }: SetLinkOptions = {}): Command =>
  (state, dispatch) => {
    const type = state.schema.marks.link;
    const range = linkTarget(state);
    if (!type || !range || !isSafeURL(href) || !canMark(state, range.from, range.to, type)) return false;
    if (dispatch) {
      const old = linkAt(state) ? type.isInSet(state.doc.nodeAt(range.from)?.marks ?? []) : undefined;
      const mark = type.create({ href, title: title === undefined ? (old?.attrs.title ?? null) : title });
      dispatch(state.tr.removeMark(range.from, range.to, type).addMark(range.from, range.to, mark));
    }
    return true;
  };

/** Take off the link around the cursor or selection, all of it, or every link in the selection. */
export const removeLink: Command = (state, dispatch) => {
  const type = state.schema.marks.link;
  if (!type) return false;
  const range = linkAt(state) ?? state.selection;
  if (!state.doc.rangeHasMark(range.from, range.to, type)) return false;
  dispatch?.(state.tr.removeMark(range.from, range.to, type));
  return true;
};

/** A URL pasted over selected text links it, as one undo step, instead of replacing it. */
const pasteOverSelection = () =>
  new Plugin({
    props: {
      handlePaste(view, event) {
        const text = event.clipboardData?.getData("text/plain")?.trim();
        if (!text || !URL_PATTERN.test(text) || view.state.selection.empty) return false;
        return setLink(text)(view.state, view.dispatch);
      },
    },
  });

/**
 * Where the text can't be edited (the `"comment"` and `"view"` modes), a click on a link opens it in
 * a new tab, as on a page; a press dragged into a selection doesn't. Where it can, a click places
 * the cursor in the link, and the link popover offers to open it.
 */
const openOnClick = () => {
  // Where each view's last press went down, to tell a click from a drag that selects.
  const pressed = new WeakMap<EditorView, { x: number; y: number }>();
  return new Plugin({
    props: {
      handleDOMEvents: {
        mousedown(view, event) {
          pressed.set(view, { x: event.clientX, y: event.clientY });
          return false;
        },
        click(view, event) {
          if (view.editable || event.button !== 0 || !isElement(event.target)) return false;
          const link = event.target.closest("a[href]");
          const href = link?.getAttribute("href");
          if (!link || !href || !view.dom.contains(link) || !isSafeURL(href)) return false;
          const from = pressed.get(view);
          if (from && Math.hypot(event.clientX - from.x, event.clientY - from.y) > 4) return false;
          event.preventDefault();
          view.dom.ownerDocument.defaultView?.open(href, "_blank", "noopener,noreferrer");
          return true;
        },
      },
    },
  });
};

/** Punctuation that ends a sentence rather than a URL typed before it: `see example.com.` */
const TRAILING_PUNCTUATION = /[.,;:!?'")\]]+$/;

/**
 * A web address typed and followed by a space becomes a link: `https://…`, `http://…` or `www.…`.
 * Not in code, nor in text that is already a link. Backspace right after takes it back.
 */
const autolinkRule = (type: MarkType) =>
  new InputRule(
    /(?:^|[\s(])((?:https?:\/\/|www\.)[^\s<>]+)\s$/i,
    (state, match, start, end) => {
      const typed = match[1];
      if (!typed) return null;
      const url = typed.replace(TRAILING_PUNCTUATION, "");
      const href = normalizeHref(url);
      // The rule fires on the space, which isn't in the document yet: the address ends just before it.
      const space = start + match[0].length - 1;
      const from = space - typed.length;
      const to = from + url.length;
      if (!href || from >= to || state.doc.rangeHasMark(from, to, type) || !canMark(state, from, to, type)) return null;
      return state.tr.insertText(match[0].slice(-1), space, end).addMark(from, to, type.create({ href }));
    },
    { inCodeMark: false },
  );

/** Options for `defineLink`. */
export interface LinkOptions {
  /** Whether a web address typed and followed by a space becomes a link. Default true. */
  autolink?: boolean;
}

/**
 * Links: `setLink(href)`, `removeLink` and `linkAt(state)`. A URL pasted over selected text links
 * it, and a web address typed and followed by a space becomes one. Where the text can't be edited,
 * a click on a link opens it in a new tab. Only web, mail, phone and relative links are kept
 * (`isSafeURL`). Editing a link in a popover, with ⌘K, is `@editor-components/link-popover`.
 * A web address pasted over no selection can become a mention, a bookmark or an embed: see
 * `pasteLinkChoices`.
 */
export function defineLink({ autolink = true }: LinkOptions = {}) {
  return union(
    defineMarks({
      link: {
        attrs: { href: { validate: "string" }, title: { default: null } },
        inclusive: false,
        parseDOM: [
          {
            tag: "a[href]",
            getAttrs: (dom) => {
              const href = dom.getAttribute("href") ?? "";
              return isSafeURL(href) && { href, title: dom.getAttribute("title") };
            },
          },
        ],
        toDOM: (mark) => ["a", { href: isSafeURL(mark.attrs.href) ? mark.attrs.href : null, title: mark.attrs.title }, 0],
      },
    }),
    definePlugin(pasteOverSelection()),
    definePlugin(openOnClick()),
    autolink ? defineInputRule(({ schema }) => autolinkRule(markType(schema, "link"))) : union(),
  );
}
