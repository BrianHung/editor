import {
  StateEffect,
  nodeSpecs,
  plugin,
  requestMeasure,
  attrsReader,
  type Command,
  changedMapping,
  changedRanges,
  isDOMElement,
  scrollerOf,
  decorationAttributesOf,
  type Extension,
} from "@editor-components/core";
import { blockType } from "@editor-components/extensions/block-types";
import { leafContainer, markdownRule, tokenAttrs, writeContainer } from "@editor-components/markdown/rules";
import { Plugin, PluginKey, type Transaction, type EditorState, NodeSelection, Selection, TextSelection } from "prosemirror-state";
import { Decoration, DecorationSet, type EditorView } from "prosemirror-view";
import { resolveColor } from "@editor-components/extensions/color";
import type { AttributeSpec, Node, NodeSpec, NodeType } from "prosemirror-model";

/**
 * A heading in the document, as a table of contents lists it. It holds no position, so typing above
 * it keeps the same object: `tableOfContents.headingPosOf(state, heading)` is where it is now.
 */
export interface HeadingEntry {
  /** The heading's block id, from `@editor-components/block-ids`; null until it has one. */
  readonly id: string | null;
  /** 1 for the largest. */
  readonly level: number;
  /** Its words. */
  readonly text: string;
}

function isHeading(type: NodeType): boolean {
  if (!type.spec.attrs || !("level" in type.spec.attrs)) return false;
  return type.name === "heading" || (type.spec.group ?? "").split(" ").includes("heading");
}

/** A heading's words: its text, or for one that holds blocks (a heading that folds), its first block's. */
const titleOf = (node: Node) => (node.isTextblock ? node.textContent : (node.firstChild?.textContent ?? "")).trim();

/** The node as a table of contents lists it, or null when it isn't a heading or has no words. */
function headingOf(node: Node): HeadingEntry | null {
  if (!isHeading(node.type)) return null;
  const text = titleOf(node);
  const id = node.attrs.id;
  return text ? { id: typeof id === "string" ? id : null, level: Number(node.attrs.level) || 1, text } : null;
}

/** The headings in a document, in order, with the position before and after each. */
interface Outline {
  readonly headings: readonly HeadingEntry[];
  readonly positions: readonly number[];
  readonly ends: readonly number[];
}

interface Found {
  heading: HeadingEntry;
  pos: number;
  end: number;
}

/** The headings between `from` and `to` in `doc`, in order. */
function scan(doc: Node, from = 0, to = doc.content.size): Found[] {
  const found: Found[] = [];
  doc.nodesBetween(from, to, (node, pos) => {
    const heading = headingOf(node);
    if (heading) found.push({ heading, pos, end: pos + node.nodeSize });
    return !node.isTextblock;
  });
  return found;
}

function outlineFrom(found: readonly Found[], previous?: Outline): Outline {
  const headings = found.map((f) => f.heading);
  const same = !!previous && headings.length === previous.headings.length && headings.every((h, i) => h === previous.headings[i]);
  return { headings: same ? previous.headings : headings, positions: found.map((f) => f.pos), ends: found.map((f) => f.end) };
}

const outlineKey = new PluginKey<Outline>("outline");

const unconfigured = new WeakMap<Node, Outline>();

function outlineIn(state: EditorState): Outline {
  const kept = outlineKey.getState(state);
  if (kept) return kept;
  let outline = unconfigured.get(state.doc);
  if (!outline) unconfigured.set(state.doc, (outline = outlineFrom(scan(state.doc))));
  return outline;
}

function headingsOf(state: EditorState): readonly HeadingEntry[] {
  return outlineIn(state).headings;
}

function headingPosOf(state: EditorState, heading: HeadingEntry): number | null {
  const outline = outlineIn(state);
  const i = outline.headings.indexOf(heading);
  return i < 0 ? null : (outline.positions[i] ?? null);
}

/** How `tableOfContents.scrollTo` moves. */
export interface ScrollToHeadingOptions {
  /** `"auto"`, a jump, or `"smooth"`; smooth is a jump when the reader prefers reduced motion. Default `"auto"`. */
  behavior?: ScrollBehavior | undefined;
}

/** The heading a table of contents last went to, and how it scrolls there. */
interface Target {
  pos: number;
  behavior: ScrollBehavior;
}

const setTarget = StateEffect.define<Target>({ name: "setTarget" });

const scrollToHeading =
  (target: HeadingEntry | string, { behavior = "auto" }: ScrollToHeadingOptions = {}): Command =>
  (state, dispatch) => {
    const heading = typeof target === "string" ? headingsOf(state).find((h) => h.id === target) : target;
    const pos = heading ? headingPosOf(state, heading) : null;
    if (pos === null) return false;
    dispatch?.(StateEffect.add(state.tr.setSelection(Selection.near(state.doc.resolve(pos + 1))), setTarget.of({ pos, behavior })).scrollIntoView());
    return true;
  };

/** The table of contents block's attributes. */
export interface TableOfContentsAttrs {
  /** A text color: a palette's name (`"blue"`) or a CSS color, as `color` takes them; null for the muted default. */
  color: string | null;
}

const tocAttrs = { color: { default: null, validate: "string|null" } } as const satisfies Record<string, AttributeSpec>;

const tableOfContentsAttrsOf = attrsReader(tocAttrs);

const tableOfContentsSpec: NodeSpec = {
  group: "block",
  atom: true,
  selectable: true,
  draggable: true,
  attrs: tocAttrs,
  parseDOM: [{ tag: "nav[data-node=table-of-contents]", getAttrs: (dom) => ({ color: dom.getAttribute("data-color") }) }],
  toDOM: (node) => {
    const { color: value } = tableOfContentsAttrsOf(node);
    const css = value ? resolveColor(value, "color") : undefined;
    return ["nav", { "data-node": "table-of-contents", ...(value ? { "data-color": value } : {}), ...(css ? { style: `color: ${css}` } : {}) }];
  },
};

const insertTableOfContents: Command = (state, dispatch) => {
  const type = state.schema.nodes.table_of_contents;
  if (!type) return false;
  const { $from } = state.selection;
  const fits = (pos: number, replace: boolean) => {
    const $at = state.doc.resolve(pos);
    return $at.parent.canReplaceWith($at.index(), $at.index() + (replace ? 1 : 0), type);
  };
  const emptyLine = $from.depth > 0 && $from.parent.isTextblock && $from.parent.content.size === 0 && fits($from.before(), true);
  // A block selected whole (a divider, an image, one in a quote or a list): after it, where it is.
  const from = !$from.parent.inlineContent ? state.selection.to : emptyLine ? $from.before() : $from.after();
  if (!fits(from, emptyLine)) return false;
  if (dispatch) {
    const tr = state.tr.replaceWith(from, emptyLine ? $from.after() : from, type.create());
    const after = from + 1;
    const next = tr.doc.resolve(after).nodeAfter;
    const line = tr.doc.resolve(after).parent.contentMatchAt(tr.doc.resolve(after).index()).defaultType;
    if (!next?.isTextblock && line?.isTextblock) tr.insert(after, line.create());
    tr.setSelection(tr.doc.resolve(after).nodeAfter?.isTextblock ? TextSelection.create(tr.doc, after + 1) : Selection.near(tr.doc.resolve(after)));
    dispatch(tr.scrollIntoView());
  }
  return true;
};

const setTableOfContentsColor =
  (color: string | null, pos?: number): Command =>
  (state, dispatch) => {
    const at = pos ?? (state.selection instanceof NodeSelection ? state.selection.from : -1);
    const node = at < 0 || at > state.doc.content.size ? null : state.doc.nodeAt(at);
    if (node?.type.name !== "table_of_contents" || tableOfContentsAttrsOf(node).color === color) return false;
    dispatch?.(state.tr.setNodeAttribute(at, "color", color));
    return true;
  };

const sameHeading = (a: HeadingEntry, b: HeadingEntry) => a.id === b.id && a.level === b.level && a.text === b.text;

/**
 * The outline after `tr`: a heading no change reached keeps its object and maps its place, and only
 * the ranges the change touched are read again. A heading read again the same keeps its object too,
 * and with none added, gone, reordered or changed the list is the same array.
 */
function updateOutline(outline: Outline, tr: Transaction): Outline {
  const mapping = changedMapping(tr);
  const ranges = changedRanges([tr]);
  // As `nodesBetween` overlaps: a heading that only borders a change is kept, not read again.
  const touched = (from: number, to: number) => ranges.some((r) => r.from < to && r.to > from);
  const next: Found[] = [];
  const reread = new Map<number, HeadingEntry>();
  outline.headings.forEach((heading, i) => {
    const from = mapping.mapResult(outline.positions[i] ?? 0, 1);
    const to = mapping.mapResult(outline.ends[i] ?? 0, -1);
    if (from.deleted || to.deleted || to.pos <= from.pos) return;
    if (touched(from.pos, to.pos)) reread.set(from.pos, heading);
    else next.push({ heading, pos: from.pos, end: to.pos });
  });
  const kept = new Set(next.map((n) => n.pos));
  for (const range of ranges)
    for (const found of scan(tr.doc, range.from, range.to)) {
      if (kept.has(found.pos)) continue;
      kept.add(found.pos);
      const old = reread.get(found.pos);
      next.push(old && sameHeading(old, found.heading) ? { ...found, heading: old } : found);
    }
  next.sort((a, b) => a.pos - b.pos);
  return outlineFrom(next, outline);
}

const outlinePlugin = new Plugin<Outline>({
  key: outlineKey,
  state: {
    init: (_, state) => outlineFrom(scan(state.doc)),
    apply: (tr, outline) => (tr.docChanged ? updateOutline(outline, tr) : outline),
  },
});

/** The heading last gone to, marked until the next edit or selection. */
const targetKey = new PluginKey<Target | null>("tableOfContents");

/** The attribute the heading last gone to has, until the next edit or selection. */
const TARGET_ATTR = "data-toc-target";

const reducedMotion = (el: Element) => !!el.ownerDocument.defaultView?.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/**
 * In the view's next measure, scroll only the box `el` scrolls in, not the page around it, so `el`
 * sits its `scroll-margin-top` below the box's top.
 */
const scrollToTop = (view: EditorView, el: Element, behavior: ScrollBehavior) =>
  requestMeasure(view, {
    key: scrollToTop,
    read: () => {
      const box = scrollerOf(el, { overflowing: true });
      const margin = Number.parseFloat(el.ownerDocument.defaultView?.getComputedStyle(el).scrollMarginTop ?? "") || 0;
      return { box, offset: el.getBoundingClientRect().top - (box ? box.getBoundingClientRect().top : 0) - margin };
    },
    write: ({ box, offset }) => (box ?? el.ownerDocument.defaultView)?.scrollBy({ top: offset, behavior }),
  });

const targetPlugin = new Plugin<Target | null>({
  key: targetKey,
  state: {
    init: () => null,
    apply(tr, prev) {
      const set = StateEffect.valuesOf(tr, setTarget).at(-1);
      if (set !== undefined) return set;
      return prev === null || tr.docChanged || tr.selectionSet ? null : prev;
    },
  },
  props: {
    decorations(state) {
      const target = targetKey.getState(state);
      const node = target && state.doc.nodeAt(target.pos);
      return target && node
        ? DecorationSet.create(state.doc, [
            Decoration.node(target.pos, target.pos + node.nodeSize, decorationAttributesOf(state, "toc-target", { [TARGET_ATTR]: "" })),
          ])
        : null;
    },
    // The heading gone to scrolls to the top of its box, where prosemirror-view would only bring the cursor into view.
    handleScrollToSelection(view) {
      const target = targetKey.getState(view.state);
      const dom = target && view.nodeDOM(target.pos);
      if (!target || !isDOMElement(dom)) return false;
      scrollToTop(view, dom, target.behavior === "smooth" && reducedMotion(dom) ? "auto" : target.behavior);
      return true;
    },
  },
});

/**
 * A table of contents: the `table_of_contents` block, the headings kept in plugin state
 * (`tableOfContents.headingsOf`), and the mark on the heading `tableOfContents.scrollTo` went to.
 */
export function tableOfContents(): Extension {
  return [
    nodeSpecs.of({ table_of_contents: tableOfContentsSpec }),
    plugin.of(outlinePlugin),
    plugin.of(targetPlugin),
    blockType.of({
      id: "table-of-contents",
      title: "Table of contents",
      description: "Show an outline of your page.",
      group: "block",
      keywords: ["toc", "outline"],
      icon: "tableOfContents",
      node: "table_of_contents",
      insert: insertTableOfContents,
    }),
    tableOfContents.markdown,
  ];
}

/** A table of contents is drawn from the headings, so it is an empty container in their place: `:::toc` and `:::`, with its color. */
tableOfContents.markdown = markdownRule.of({
  containers: { table_of_contents: true },
  nodes: { table_of_contents: (state, node) => writeContainer(state, node, "toc", tableOfContentsAttrsOf(node)) },
  tokens: { container_toc: { node: "table_of_contents", getAttrs: (token) => ({ color: tokenAttrs(token).color ?? null }) } },
  plugins: [leafContainer("toc", { caption: false })],
});

/** A table of contents' text `color`, a palette's name or a CSS color, or null for the page's. */
tableOfContents.attrsOf = tableOfContentsAttrsOf;

/**
 * A block that lists the document's headings: an atom, so it holds nothing of its own and is drawn
 * from the headings as they are. In HTML it is an empty `<nav data-node="table-of-contents">`; its view
 * (`tableOfContents()` from `@editor-components/table-of-contents/react`) fills it in.
 */
tableOfContents.spec = tableOfContentsSpec;

/** The position before `heading` in `state`, or null when it isn't one of `tableOfContents.headingsOf(state)`. */
tableOfContents.headingPosOf = headingPosOf;

/**
 * The headings in a state, in order: `[{ id, level, text }]`, leaving out those with no words. With
 * `tableOfContents()` they are kept as the document changes, and an edit that changes none of
 * them, typing above one included, keeps the same array, so a view that draws them doesn't redraw.
 * Without it they are read once per document asked about.
 */
tableOfContents.headingsOf = headingsOf;

/**
 * Put a table of contents in place of the empty line the cursor is on, or after the block it is in
 * or has selected (or the empty line, where it can't give way: a list item's first), and the cursor
 * in the line after it (a new one, if none follows).
 */
tableOfContents.insert = insertTableOfContents;

/**
 * Whether a node type is a heading: it has a `level` attribute, and is `heading` or in the `heading`
 * group. Put a heading of your own (one that holds blocks, say) in that group to have it listed.
 */
tableOfContents.isHeading = isHeading;

/**
 * Go to a heading, one of `tableOfContents.headingsOf(state)` or the heading with that id: the cursor at its start,
 * and the view scrolled so it lands its `scroll-margin-top` below the top of the box it scrolls in,
 * the page around that box staying put. It is marked with `[data-toc-target]` until the next edit or
 * selection. The view scrolls only with the cursor in it, so focus it first, as a link to it does.
 */
tableOfContents.scrollTo = scrollToHeading;

/**
 * Give the table of contents at `pos`, or the selected one, a text color: a palette's name or a CSS
 * color, or null for the default. Fails when it has that color.
 */
tableOfContents.setColor = setTableOfContentsColor;
