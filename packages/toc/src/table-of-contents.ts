import { Effect, nodeSpecs, plugins, requestMeasure, union } from "@editor-components/core";
import { changedMapping, changedRanges, isDOMElement } from "@editor-components/core/internal";
import { blockType } from "@editor-components/extensions/block-types";
import { scrollerOf } from "@editor-components/extensions/scroller";
import { leafContainer, markdownRules, tokenAttrs, writeContainer } from "@editor-components/markdown/rules";
import { Plugin, PluginKey, type Transaction } from "prosemirror-state";
import { Decoration, DecorationSet, type EditorView } from "prosemirror-view";
import {
  type Heading,
  type Outline,
  type Found,
  scan,
  outlineFrom,
  outlineKey,
  type Target,
  setTarget,
  tableOfContentsAttrsOf,
  tableOfContentsSpec,
  insertTableOfContents,
  headingPosOf,
  headingsOf,
  isHeading,
  scrollToHeading,
  setTableOfContentsColor,
} from "./headings";

const sameHeading = (a: Heading, b: Heading) => a.id === b.id && a.level === b.level && a.text === b.text;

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
  const reread = new Map<number, Heading>();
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
      const set = Effect.valuesOf(tr, setTarget).at(-1);
      if (set !== undefined) return set;
      return prev === null || tr.docChanged || tr.selectionSet ? null : prev;
    },
  },
  props: {
    decorations(state) {
      const target = targetKey.getState(state);
      const node = target && state.doc.nodeAt(target.pos);
      return target && node ? DecorationSet.create(state.doc, [Decoration.node(target.pos, target.pos + node.nodeSize, { [TARGET_ATTR]: "" })]) : null;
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
export function tableOfContents() {
  return union(
    nodeSpecs.of({ table_of_contents: tableOfContentsSpec }),
    plugins.of(outlinePlugin),
    plugins.of(targetPlugin),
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
  );
}

/** A table of contents is drawn from the headings, so it is an empty container in their place: `:::toc` and `:::`, with its color. */
tableOfContents.markdown = markdownRules.of({
  containers: { table_of_contents: true },
  nodes: { table_of_contents: (state, node) => writeContainer(state, node, "toc", tableOfContentsAttrsOf(node)) },
  tokens: { container_toc: { node: "table_of_contents", getAttrs: (token) => ({ color: tokenAttrs(token).color ?? null }) } },
  plugins: [leafContainer("toc", { caption: false })],
});

/** A table of contents' text `color`, a palette's name or a CSS color, or null for the page's. */
tableOfContents.attrsOf = tableOfContentsAttrsOf;

/**
 * A block that lists the document's headings: an atom, so it holds nothing of its own and is drawn
 * from the headings as they are. In HTML it is an empty `<nav data-node="table_of_contents">`; its view
 * (`tableOfContents()` from `@editor-components/toc/react`) fills it in.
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
