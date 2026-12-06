import { defineFacet, defineNodes, definePlugin, facetValue, union } from "@editor-components/core";
import { resolveColor } from "@editor-components/extensions/color";
import type { Attrs, Node, NodeSpec, NodeType } from "prosemirror-model";
import { type Command, type EditorState, Plugin, PluginKey, Selection, TextSelection } from "prosemirror-state";
import { Decoration, DecorationSet } from "prosemirror-view";

/** A heading in the document, as a table of contents lists it. */
export interface Heading {
  /** The heading's block id, from `@editor-components/block-ids`; null until it has one. */
  id: string | null;
  /** 1 for the largest. */
  level: number;
  /** Its words. */
  text: string;
  /** The position before it. */
  pos: number;
}

/**
 * Whether a node type is a heading: it has a `level` attribute, and is in the `heading` group or has
 * "heading" in its name. So a heading that folds, or one of your own, is listed too.
 */
export function isHeading(type: NodeType): boolean {
  if (!type.spec.attrs || !("level" in type.spec.attrs)) return false;
  return (type.spec.group ?? "").split(" ").includes("heading") || type.name.includes("heading");
}

/** A heading's words: its text, or for one that holds blocks (a heading that folds), its first block's. */
const titleOf = (node: Node) => (node.isTextblock ? node.textContent : (node.firstChild?.textContent ?? "")).trim();

/** The headings in a document, in order. Headings with no words are left out. */
export function listHeadings(doc: Node): readonly Heading[] {
  const out: Heading[] = [];
  doc.descendants((node, pos) => {
    if (isHeading(node.type)) {
      const text = titleOf(node);
      const id = node.attrs.id;
      if (text) out.push({ id: typeof id === "string" ? id : null, level: Number(node.attrs.level) || 1, text, pos });
    }
    return !node.isTextblock;
  });
  return out;
}

const sameHeadings = (a: readonly Heading[] | null, b: readonly Heading[] | null) =>
  a === b ||
  (!!a &&
    !!b &&
    a.length === b.length &&
    a.every((h, i) => {
      const o = b[i]!;
      return h.id === o.id && h.level === o.level && h.text === o.text && h.pos === o.pos;
    }));

/**
 * The document's headings, read again only when the document changes. An edit that leaves every
 * heading where it was keeps the same array, so a view that draws them doesn't redraw.
 */
export const headingsFacet = defineFacet<readonly Heading[], readonly Heading[] | null>({
  name: "headings",
  combine: (inputs) => inputs[0] ?? null,
  compare: sameHeadings,
});

const unconfigured = new WeakMap<Node, readonly Heading[]>();

/**
 * The headings in a state: `[{ id, level, text, pos }]`. With `defineTableOfContents()` they are
 * worked out once per document; without it, once per document asked about.
 */
export function headings(state: EditorState): readonly Heading[] {
  const listed = facetValue(state, headingsFacet);
  if (listed) return listed;
  let list = unconfigured.get(state.doc);
  if (!list) unconfigured.set(state.doc, (list = listHeadings(state.doc)));
  return list;
}

/** The heading a table of contents last went to, marked until the next edit or selection. */
export const tocKey = new PluginKey<number | null>("tableOfContents");

/** The attribute the heading last gone to has, until the next edit or selection: `[data-toc-target]`. */
export const TARGET_ATTR = "data-toc-target";

const targetPlugin = new Plugin<number | null>({
  key: tocKey,
  state: {
    init: () => null,
    apply(tr, prev) {
      const set = tr.getMeta(tocKey) as number | null | undefined;
      if (set !== undefined) return set;
      return prev === null || tr.docChanged || tr.selectionSet ? null : prev;
    },
  },
  props: {
    decorations(state) {
      const pos = tocKey.getState(state);
      const node = pos == null ? null : state.doc.nodeAt(pos);
      return node && pos != null ? DecorationSet.create(state.doc, [Decoration.node(pos, pos + node.nodeSize, { [TARGET_ATTR]: "" })]) : null;
    },
  },
});

/** How `scrollToHeading` moves. */
export interface ScrollToHeadingOptions {
  /** `"auto"`, a jump, or `"smooth"`; smooth is a jump when the reader prefers reduced motion. Default `"auto"`. */
  behavior?: ScrollBehavior;
}

const reducedMotion = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

/** The nearest ancestor that scrolls vertically, or null for the page. */
export function scrollParent(el: Element): Element | null {
  for (let at = el.parentElement; at; at = at.parentElement) {
    const { overflowY } = getComputedStyle(at);
    if ((overflowY === "auto" || overflowY === "scroll" || overflowY === "overlay") && at.scrollHeight > at.clientHeight) return at;
  }
  return null;
}

/** Scroll only the box `el` scrolls in, not the page around it, so `el` sits its `scroll-margin-top` below the box's top. */
function scrollToTop(el: Element, behavior: ScrollBehavior) {
  const box = scrollParent(el);
  const margin = Number.parseFloat(getComputedStyle(el).scrollMarginTop) || 0;
  const offset = el.getBoundingClientRect().top - (box ? box.getBoundingClientRect().top : 0) - margin;
  (box ?? el.ownerDocument.defaultView)?.scrollBy({ top: offset, behavior });
}

/**
 * Scroll to a heading, by its id or the position before it, and put the cursor at its start. The
 * heading is marked with `[data-toc-target]` until the next edit or selection. It lands its
 * `scroll-margin-top` below the top of the box it scrolls in; the page around that box stays put.
 * Without a view it only moves the cursor.
 */
export const scrollToHeading =
  (target: string | number, { behavior = "auto" }: ScrollToHeadingOptions = {}): Command =>
  (state, dispatch, view) => {
    const heading = headings(state).find((h) => (typeof target === "string" ? h.id === target : h.pos === target));
    if (!heading) return false;
    if (dispatch) {
      const $inside = state.doc.resolve(heading.pos + 1);
      dispatch(state.tr.setSelection(Selection.near($inside)).setMeta(tocKey, heading.pos));
      if (view) {
        view.focus();
        const dom = view.nodeDOM(heading.pos);
        if (dom instanceof Element) scrollToTop(dom, behavior === "smooth" && reducedMotion() ? "auto" : behavior);
      }
    }
    return true;
  };

/** The table of contents block's attributes. */
export interface TableOfContentsAttrs {
  /** A text color: a palette's name (`"blue"`) or a CSS color, as `defineColor` takes them; null for the muted default. */
  color: string | null;
}

/**
 * A block that lists the document's headings: an atom, so it holds nothing of its own and is drawn
 * from the headings as they are. In HTML it is an empty `<nav data-table-of-contents>`; its view
 * (`defineTableOfContentsViews` from `@editor-components/toc/react`) fills it in.
 */
export const tableOfContents: NodeSpec = {
  group: "block",
  atom: true,
  selectable: true,
  draggable: true,
  attrs: { color: { default: null, validate: "string|null" } },
  parseDOM: [
    {
      tag: "nav[data-table-of-contents]",
      // `data-text-color` is how earlier versions wrote it.
      getAttrs: (dom) => ({ color: (dom as HTMLElement).getAttribute("data-color") ?? (dom as HTMLElement).getAttribute("data-text-color") }),
    },
  ],
  toDOM: (node) => {
    const color = node.attrs.color as string | null;
    const css = color ? resolveColor(color, "color") : undefined;
    return ["nav", { "data-table-of-contents": "", ...(color ? { "data-color": color } : {}), ...(css ? { style: `color: ${css}` } : {}) }];
  },
};

/**
 * Put a table of contents in place of the empty line the cursor is on, or after the block it is in
 * or has selected,
 * and the cursor in the line after it (a new one, if none follows).
 */
export const insertTableOfContents =
  (attrs?: Partial<TableOfContentsAttrs>): Command =>
  (state, dispatch) => {
    const type = state.schema.nodes.table_of_contents;
    if (!type) return false;
    const { $from } = state.selection;
    const emptyLine = $from.depth > 0 && $from.parent.isTextblock && $from.parent.content.size === 0;
    // A block selected whole (a divider, an image): after it.
    const from = $from.depth === 0 ? state.selection.to : emptyLine ? $from.before() : $from.after();
    const $at = state.doc.resolve(from);
    if (!$at.parent.canReplaceWith($at.index(), $at.index() + (emptyLine ? 1 : 0), type)) return false;
    if (dispatch) {
      const tr = state.tr.replaceWith(from, emptyLine ? $from.after() : from, type.create(attrs as Attrs));
      const after = from + 1;
      const next = tr.doc.resolve(after).nodeAfter;
      const line = tr.doc.resolve(after).parent.contentMatchAt(tr.doc.resolve(after).index()).defaultType;
      if (!next?.isTextblock && line?.isTextblock) tr.insert(after, line.create());
      tr.setSelection(tr.doc.resolve(after).nodeAfter?.isTextblock ? TextSelection.create(tr.doc, after + 1) : Selection.near(tr.doc.resolve(after)));
      dispatch(tr.scrollIntoView());
    }
    return true;
  };

/** Give a table of contents at `pos` a text color, a palette's name or a CSS color, or null for the default. */
export const setTableOfContentsColor =
  (pos: number, color: string | null): Command =>
  (state, dispatch) => {
    if (state.doc.nodeAt(pos)?.type.name !== "table_of_contents") return false;
    dispatch?.(state.tr.setNodeAttribute(pos, "color", color));
    return true;
  };

/**
 * A table of contents: the `table_of_contents` block, the headings as a facet (`headings(state)`),
 * and the mark on the heading `scrollToHeading` went to. Add `defineBlockIds()` from
 * `@editor-components/block-ids` for each heading's `id`.
 *
 * The block renders as an empty `<nav>`; add `defineTableOfContentsViews()` from
 * `@editor-components/toc/react` to draw it.
 */
export function defineTableOfContents() {
  return union(
    defineNodes({ table_of_contents: tableOfContents }),
    headingsFacet.derive((state) => listHeadings(state.doc)),
    definePlugin(targetPlugin),
  );
}
