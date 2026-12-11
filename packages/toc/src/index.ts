import { addEffects, blockTypes, defineEffect, defineFacet, defineNodes, definePlugin, effectOf, facetValue, union } from "@editor-components/core";
import { resolveColor } from "@editor-components/extensions/color";
import type { Node, NodeSpec, NodeType } from "prosemirror-model";
import { type Command, type EditorState, NodeSelection, Plugin, PluginKey, Selection, TextSelection } from "prosemirror-state";
import { Decoration, DecorationSet } from "prosemirror-view";
import { scrollParent } from "./scroll";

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
 * Whether a node type is a heading: it has a `level` attribute, and is `heading` or in the `heading`
 * group. Put a heading of your own (one that holds blocks, say) in that group to have it listed.
 */
export function isHeading(type: NodeType): boolean {
  if (!type.spec.attrs || !("level" in type.spec.attrs)) return false;
  return type.name === "heading" || (type.spec.group ?? "").split(" ").includes("heading");
}

/** A heading's words: its text, or for one that holds blocks (a heading that folds), its first block's. */
const titleOf = (node: Node) => (node.isTextblock ? node.textContent : (node.firstChild?.textContent ?? "")).trim();

/** The headings in a document, in order. Headings with no words are left out. */
function listHeadings(doc: Node): readonly Heading[] {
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
      const o = b[i];
      return !!o && h.id === o.id && h.level === o.level && h.text === o.text && h.pos === o.pos;
    }));

/**
 * The document's headings, read again only when the document changes. An edit that changes no
 * heading and moves none keeps the same array, so a view that draws them doesn't redraw.
 */
const headingsFacet = defineFacet<readonly Heading[], readonly Heading[] | null>({
  name: "headings",
  combine: (inputs) => inputs[0] ?? null,
  compare: sameHeadings,
});

const unconfigured = new WeakMap<Node, readonly Heading[]>();

/**
 * The headings in a state: `[{ id, level, text, pos }]`. With `defineTableOfContents()` they are
 * worked out once per document; without it, once per document asked about.
 */
export function headingsOf(state: EditorState): readonly Heading[] {
  const listed = facetValue(state, headingsFacet);
  if (listed) return listed;
  let list = unconfigured.get(state.doc);
  if (!list) unconfigured.set(state.doc, (list = listHeadings(state.doc)));
  return list;
}

/** The heading a table of contents last went to, marked until the next edit or selection. */
const tocKey = new PluginKey<number | null>("tableOfContents");

/** The attribute the heading last gone to has, until the next edit or selection. */
const TARGET_ATTR = "data-toc-target";

/** Mark the heading at a position as the one last gone to. */
const setTarget = defineEffect<number>();

const targetPlugin = new Plugin<number | null>({
  key: tocKey,
  state: {
    init: () => null,
    apply(tr, prev) {
      const set = effectOf(tr, setTarget);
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
    const heading = headingsOf(state).find((h) => (typeof target === "string" ? h.id === target : h.pos === target));
    if (!heading) return false;
    if (dispatch) {
      const $inside = state.doc.resolve(heading.pos + 1);
      dispatch(addEffects(state.tr.setSelection(Selection.near($inside)), setTarget.of(heading.pos)));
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

/** A table of contents' attributes, typed. */
export const tableOfContentsAttrsOf = (node: Node): TableOfContentsAttrs => ({ color: typeof node.attrs.color === "string" ? node.attrs.color : null });

/**
 * A block that lists the document's headings: an atom, so it holds nothing of its own and is drawn
 * from the headings as they are. In HTML it is an empty `<nav data-node="table_of_contents">`; its view
 * (`defineTableOfContentsViews` from `@editor-components/toc/react`) fills it in.
 */
export const tableOfContents: NodeSpec = {
  group: "block",
  atom: true,
  selectable: true,
  draggable: true,
  attrs: { color: { default: null, validate: "string|null" } },
  parseDOM: [{ tag: "nav[data-node=table_of_contents]", getAttrs: (dom) => ({ color: dom.getAttribute("data-color") }) }],
  toDOM: (node) => {
    const { color } = tableOfContentsAttrsOf(node);
    const css = color ? resolveColor(color, "color") : undefined;
    return ["nav", { "data-node": "table_of_contents", ...(color ? { "data-color": color } : {}), ...(css ? { style: `color: ${css}` } : {}) }];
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
      const tr = state.tr.replaceWith(from, emptyLine ? $from.after() : from, type.create(attrs));
      const after = from + 1;
      const next = tr.doc.resolve(after).nodeAfter;
      const line = tr.doc.resolve(after).parent.contentMatchAt(tr.doc.resolve(after).index()).defaultType;
      if (!next?.isTextblock && line?.isTextblock) tr.insert(after, line.create());
      tr.setSelection(tr.doc.resolve(after).nodeAfter?.isTextblock ? TextSelection.create(tr.doc, after + 1) : Selection.near(tr.doc.resolve(after)));
      dispatch(tr.scrollIntoView());
    }
    return true;
  };

/**
 * Give the table of contents at `pos`, or the selected one, a text color: a palette's name or a CSS
 * color, or null for the default.
 */
export const setTableOfContentsColor =
  (color: string | null, pos?: number): Command =>
  (state, dispatch) => {
    const at = pos ?? (state.selection instanceof NodeSelection ? state.selection.from : -1);
    if (at < 0 || state.doc.nodeAt(at)?.type.name !== "table_of_contents") return false;
    dispatch?.(state.tr.setNodeAttribute(at, "color", color));
    return true;
  };

/**
 * A table of contents: the `table_of_contents` block, the headings as a facet (`headingsOf(state)`),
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
    blockTypes.of({
      id: "table-of-contents",
      title: "Table of contents",
      description: "Show an outline of your page.",
      group: "block",
      keywords: ["toc", "outline"],
      icon: "tableOfContents",
      node: "table_of_contents",
      insert: insertTableOfContents(),
    }),
  );
}
