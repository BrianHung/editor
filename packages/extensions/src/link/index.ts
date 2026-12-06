import { defineKeymap, defineMarks, definePlugin, union } from "@editor-components/core";
import type { MarkType, Node } from "prosemirror-model";
import { type Command, type EditorState, Plugin, PluginKey, type Transaction } from "prosemirror-state";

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

/**
 * What someone typed into a link field, as an href to keep, or null when it isn't one. Bare domains
 * get `https://` (`example.com/a` is `https://example.com/a`), an email address gets `mailto:`,
 * relative links (`/docs`, `#top`, `./a`) stay as they are, and anything `isSafeHref` refuses
 * (`javascript:`) is null.
 */
export function normalizeHref(input: string): string | null {
  const text = input.trim();
  if (!text || /\s/.test(text)) return null;
  // A host before any scheme check: `localhost:3000` and `example.com:8080` read as schemes otherwise.
  if (/^(localhost|[a-z\d-]+(\.[a-z\d-]+)*\.[a-z]{2,})(:\d+)?([/?#]|$)/i.test(text)) return `https://${text}`;
  if (/^[^@/:]+@[a-z\d-]+(\.[a-z\d-]+)*\.[a-z]{2,}$/i.test(text)) return `mailto:${text}`;
  if (/^[a-z][a-z\d+.-]*:/i.test(text)) return isSafeHref(text) ? text : null;
  if (/^(\/|#|\?|\.\.?\/)/.test(text)) return text;
  return null;
}

/** A link in the document: its range and where it goes. */
export interface LinkAt {
  from: number;
  to: number;
  href: string;
}

/**
 * The link around the cursor, or around the whole selection, from its first character to its
 * last; null when there is none, or the selection reaches outside it.
 */
export function linkAt(state: EditorState): LinkAt | null {
  const type = state.schema.marks.link;
  const { $from, $to, from, to } = state.selection;
  if (!type || $from.parent !== $to.parent || !$from.parent.inlineContent) return null;
  const run = linkRuns($from.parent, $from.start(), type).find((r) => r.from <= from && to <= r.to);
  return run ?? null;
}

/** A block's runs of text carrying one link each. */
function linkRuns(parent: Node, start: number, type: MarkType): LinkAt[] {
  const runs: LinkAt[] = [];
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

/** The range of the link the cursor is in, or the selection's own range when it has one. */
export function linkRange(state: EditorState, type: MarkType): { from: number; to: number } | null {
  const { $from, from, to, empty } = state.selection;
  if (!empty) return { from, to };
  return linkRuns($from.parent, $from.start(), type).find((r) => r.from <= $from.pos && $from.pos <= r.to) ?? null;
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

/**
 * Point the link around the cursor or selection somewhere else, all of it from its first character
 * to its last; with no link there, link the selection. Refuses hrefs `isSafeHref` refuses (pass
 * typed text through `normalizeHref` first). Closes the link editor, in the same undo step.
 */
export const updateLink =
  (href: string): Command =>
  (state, dispatch) => {
    const type = state.schema.marks.link;
    const range = linkAt(state) ?? (state.selection.empty ? null : state.selection);
    if (!type || !range || !isSafeHref(href) || !canMark(state, range.from, range.to, type)) return false;
    if (dispatch) {
      const old = linkAt(state);
      const title = (old && type.isInSet(state.doc.nodeAt(old.from)?.marks ?? [])?.attrs.title) ?? null;
      const tr = state.tr.removeMark(range.from, range.to, type).addMark(range.from, range.to, type.create({ href, title }));
      dispatch(closeEditor(tr));
    }
    return true;
  };

/** Take off the link around the cursor or selection, all of it; or every link in the selection. Closes the link editor. */
export const removeLink = (): Command => (state, dispatch) => {
  const type = state.schema.marks.link;
  if (!type) return false;
  const range = linkAt(state) ?? state.selection;
  if (!state.doc.rangeHasMark(range.from, range.to, type)) return false;
  dispatch?.(closeEditor(state.tr.removeMark(range.from, range.to, type)));
  return true;
};

const editorKey = new PluginKey<boolean>("link-editor");

const closeEditor = (tr: Transaction) => tr.setMeta(editorKey, false);

/**
 * Whether the link editor is open: someone pressed ⌘K, or chose to edit a link. A popover shows a
 * field for the href while it is, filled with `linkAt(state)?.href` or empty.
 */
export const linkEditorOpen = (state: EditorState): boolean => editorKey.getState(state) ?? false;

/**
 * Open the link editor (⌘K): for the link around the cursor, or for the selected text. Does nothing
 * with only a cursor outside a link, or where links can't go (code).
 */
export const openLinkEditor = (): Command => (state, dispatch) => {
  const type = state.schema.marks.link;
  const range = linkAt(state) ?? (state.selection.empty ? null : state.selection);
  if (!type || !range || !canMark(state, range.from, range.to, type)) return false;
  dispatch?.(state.tr.setMeta(editorKey, true));
  return true;
};

/** Close the link editor without changing anything. */
export const closeLinkEditor = (): Command => (state, dispatch) => {
  if (!linkEditorOpen(state)) return false;
  dispatch?.(closeEditor(state.tr));
  return true;
};

/** The link editor's open state: open by meta, closed by meta or by the selection moving. */
const editorState = () =>
  new Plugin<boolean>({
    key: editorKey,
    state: {
      init: () => false,
      apply: (tr, open) => {
        const meta = tr.getMeta(editorKey) as boolean | undefined;
        if (meta !== undefined) return meta;
        // A click or key elsewhere moves the selection and leaves the editor; a change made by
        // someone else only maps it, and keeps it open.
        return open && !tr.selectionSet;
      },
    },
  });

/** A URL pasted over a selection links it, as one undo step, instead of replacing it. */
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
 * Links: `setLink(href)`, `updateLink(href)`, `removeLink()`, and a URL pasted over selected text
 * links it. ⌘K opens the link editor (`linkEditorOpen`) for a popover to show. Only web, mail,
 * phone and relative links are kept (`isSafeHref`).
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
    definePlugin(editorState()),
    defineKeymap({ "Mod-k": openLinkEditor() }),
  );
}
