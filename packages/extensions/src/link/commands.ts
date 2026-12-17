import { attrsReader, type Command } from "@editor-components/core";
import type { AttributeSpec, MarkType, Node } from "prosemirror-model";
import type { EditorState } from "prosemirror-state";
import { canMark } from "../utils/marks";
import { isSafeURL } from "./url";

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

export const linkAttrs = { href: { validate: "string" }, title: { default: null, validate: "string|null" } } as const satisfies Record<string, AttributeSpec>;

/** A link's `href` and `title`. */
export const linkAttrsOf = attrsReader(linkAttrs);

/** A block's runs of text carrying one link each. */
function linkRuns(parent: Node, start: number, type: MarkType): LinkRange[] {
  const runs: LinkRange[] = [];
  let pos = start;
  parent.forEach((node) => {
    const mark = type.isInSet(node.marks);
    const end = pos + node.nodeSize;
    if (mark) {
      const last = runs.at(-1);
      const { href } = linkAttrsOf(mark);
      if (last && last.to === pos && last.href === href) last.to = end;
      else runs.push({ from: pos, to: end, href });
    }
    pos = end;
  });
  return runs;
}

/** What `setLink` acts on: the whole link around the cursor or selection, or else the selected text. */
const linkTarget = (state: EditorState) => linkAt(state) ?? (state.selection.empty ? null : state.selection);

/** Options for `setLink`. */
export interface SetLinkOptions {
  /** The link's title, shown as a tooltip. Default the title the link already has, or none. */
  title?: string | null | undefined;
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
    if (!type || !range || !isSafeURL(href) || !canMark(state.doc, range.from, range.to, type)) return false;
    if (dispatch) {
      const old = linkAt(state) ? type.isInSet(state.doc.nodeAt(range.from)?.marks ?? []) : undefined;
      const mark = type.create({ href, title: title === undefined ? (old ? linkAttrsOf(old).title : null) : title });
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
