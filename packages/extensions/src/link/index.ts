import { defineMarks, definePlugin, union } from "@editor-components/core";
import type { MarkType } from "prosemirror-model";
import { type Command, type EditorState, Plugin } from "prosemirror-state";

const URL_PATTERN = /^(https?:\/\/|mailto:)[^\s]+$/i;

/**
 * Whether an href is safe to keep: web and mail links, or relative ones. `javascript:` and `data:`
 * links (in pasted HTML, say) are dropped, so the document never carries script into a page.
 */
export function isSafeHref(href: string): boolean {
  // Browsers drop tabs and newlines anywhere in a URL and spaces at its ends before reading the
  // scheme (`java\tscript:` is `javascript:`), so read it as they do.
  // biome-ignore lint/suspicious/noControlCharactersInRegex: the control characters are the point.
  const scheme = /^([a-z][a-z\d+.-]*):/i.exec(href.replace(/[\u0000-\u0020\u007f]/g, ""))?.[1]?.toLowerCase();
  return !scheme || ["http", "https", "mailto", "tel"].includes(scheme);
}

/** The range of the link the cursor is in, or the selection's own range when it has one. */
export function linkRange(state: EditorState, type: MarkType): { from: number; to: number } | null {
  const { $from, from, to, empty } = state.selection;
  if (!empty) return { from, to };
  // The block's runs of text carrying one link each; the cursor's is the one around it.
  let start = $from.start();
  const runs: { from: number; to: number; href: unknown }[] = [];
  $from.parent.forEach((node) => {
    const mark = type.isInSet(node.marks);
    const end = start + node.nodeSize;
    if (mark) {
      const last = runs.at(-1);
      if (last && last.to === start && last.href === mark.attrs.href) last.to = end;
      else runs.push({ from: start, to: end, href: mark.attrs.href });
    }
    start = end;
  });
  return runs.find((r) => r.from <= $from.pos && $from.pos <= r.to) ?? null;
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

/** Link the selection, or change the link the cursor is in. Refuses unsafe hrefs. */
export const setLink =
  (href: string, title?: string): Command =>
  (state, dispatch) => {
    const type = state.schema.marks.link;
    const range = type && linkRange(state, type);
    if (!type || !range || range.from === range.to || !isSafeHref(href)) return false;
    // Nowhere in the range takes a link (it is all code, say), so nothing would change.
    if (!canMark(state, range.from, range.to, type)) return false;
    dispatch?.(state.tr.removeMark(range.from, range.to, type).addMark(range.from, range.to, type.create({ href, title: title ?? null })));
    return true;
  };

/** Take the link off the selection, or off the whole link the cursor is in. */
export const unsetLink = (): Command => (state, dispatch) => {
  const type = state.schema.marks.link;
  const range = type && linkRange(state, type);
  if (!type || !range) return false;
  dispatch?.(state.tr.removeMark(range.from, range.to, type));
  return true;
};

/** A URL pasted over a selection links it, as in Notion and Slack, instead of replacing it. */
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
 * Links: `setLink(href)`, `unsetLink()`, and a URL pasted over selected text links it. Only web,
 * mail, phone and relative links are kept (`isSafeHref`).
 */
export function defineLink() {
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
              return isSafeHref(href) && { href, title: dom.getAttribute("title") };
            },
          },
        ],
        toDOM: (mark) => ["a", { href: isSafeHref(mark.attrs.href) ? mark.attrs.href : null, title: mark.attrs.title }, 0],
      },
    }),
    definePlugin(pasteOverSelection()),
  );
}
