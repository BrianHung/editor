import { attrsReader, type Command, Effect } from "@editor-components/core";
import { resolveColor } from "@editor-components/extensions/color";
import type { AttributeSpec, Node, NodeSpec, NodeType } from "prosemirror-model";
import { type EditorState, NodeSelection, PluginKey, Selection, TextSelection } from "prosemirror-state";

/**
 * A heading in the document, as a table of contents lists it. It holds no position, so typing above
 * it keeps the same object: `tableOfContents.headingPosOf(state, heading)` is where it is now.
 */
export interface Heading {
  /** The heading's block id, from `@editor-components/block-ids`; null until it has one. */
  readonly id: string | null;
  /** 1 for the largest. */
  readonly level: number;
  /** Its words. */
  readonly text: string;
}

export function isHeading(type: NodeType): boolean {
  if (!type.spec.attrs || !("level" in type.spec.attrs)) return false;
  return type.name === "heading" || (type.spec.group ?? "").split(" ").includes("heading");
}

/** A heading's words: its text, or for one that holds blocks (a heading that folds), its first block's. */
const titleOf = (node: Node) => (node.isTextblock ? node.textContent : (node.firstChild?.textContent ?? "")).trim();

/** The node as a table of contents lists it, or null when it isn't a heading or has no words. */
function headingOf(node: Node): Heading | null {
  if (!isHeading(node.type)) return null;
  const text = titleOf(node);
  const id = node.attrs.id;
  return text ? { id: typeof id === "string" ? id : null, level: Number(node.attrs.level) || 1, text } : null;
}

/** The headings in a document, in order, with the position before and after each. */
export interface Outline {
  readonly headings: readonly Heading[];
  readonly positions: readonly number[];
  readonly ends: readonly number[];
}

export interface Found {
  heading: Heading;
  pos: number;
  end: number;
}

/** The headings between `from` and `to` in `doc`, in order. */
export function scan(doc: Node, from = 0, to = doc.content.size): Found[] {
  const found: Found[] = [];
  doc.nodesBetween(from, to, (node, pos) => {
    const heading = headingOf(node);
    if (heading) found.push({ heading, pos, end: pos + node.nodeSize });
    return !node.isTextblock;
  });
  return found;
}

export function outlineFrom(found: readonly Found[], previous?: Outline): Outline {
  const headings = found.map((f) => f.heading);
  const same = !!previous && headings.length === previous.headings.length && headings.every((h, i) => h === previous.headings[i]);
  return { headings: same ? previous.headings : headings, positions: found.map((f) => f.pos), ends: found.map((f) => f.end) };
}

export const outlineKey = new PluginKey<Outline>("outline");

const unconfigured = new WeakMap<Node, Outline>();

function outlineIn(state: EditorState): Outline {
  const kept = outlineKey.getState(state);
  if (kept) return kept;
  let outline = unconfigured.get(state.doc);
  if (!outline) unconfigured.set(state.doc, (outline = outlineFrom(scan(state.doc))));
  return outline;
}

export function headingsOf(state: EditorState): readonly Heading[] {
  return outlineIn(state).headings;
}

export function headingPosOf(state: EditorState, heading: Heading): number | null {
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
export interface Target {
  pos: number;
  behavior: ScrollBehavior;
}

export const setTarget = Effect.define<Target>({ name: "setTarget" });

export const scrollToHeading =
  (target: Heading | string, { behavior = "auto" }: ScrollToHeadingOptions = {}): Command =>
  (state, dispatch) => {
    const heading = typeof target === "string" ? headingsOf(state).find((h) => h.id === target) : target;
    const pos = heading ? headingPosOf(state, heading) : null;
    if (pos === null) return false;
    dispatch?.(Effect.add(state.tr.setSelection(Selection.near(state.doc.resolve(pos + 1))), setTarget.of({ pos, behavior })).scrollIntoView());
    return true;
  };

/** The table of contents block's attributes. */
export interface TableOfContentsAttrs {
  /** A text color: a palette's name (`"blue"`) or a CSS color, as `color` takes them; null for the muted default. */
  color: string | null;
}

const tocAttrs = { color: { default: null, validate: "string|null" } } as const satisfies Record<string, AttributeSpec>;

export const tableOfContentsAttrsOf = attrsReader(tocAttrs);

export const tableOfContentsSpec: NodeSpec = {
  group: "block",
  atom: true,
  selectable: true,
  draggable: true,
  attrs: tocAttrs,
  parseDOM: [{ tag: "nav[data-node=table_of_contents]", getAttrs: (dom) => ({ color: dom.getAttribute("data-color") }) }],
  toDOM: (node) => {
    const { color: value } = tableOfContentsAttrsOf(node);
    const css = value ? resolveColor(value, "color") : undefined;
    return ["nav", { "data-node": "table_of_contents", ...(value ? { "data-color": value } : {}), ...(css ? { style: `color: ${css}` } : {}) }];
  },
};

export const insertTableOfContents: Command = (state, dispatch) => {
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

export const setTableOfContentsColor =
  (color: string | null, pos?: number): Command =>
  (state, dispatch) => {
    const at = pos ?? (state.selection instanceof NodeSelection ? state.selection.from : -1);
    const node = at < 0 || at > state.doc.content.size ? null : state.doc.nodeAt(at);
    if (node?.type.name !== "table_of_contents" || tableOfContentsAttrsOf(node).color === color) return false;
    dispatch?.(state.tr.setNodeAttribute(at, "color", color));
    return true;
  };
