import { defineCommand, Priority } from "@editor-components/core";
import type { Mark, MarkType, Node } from "prosemirror-model";
import { type Command, type EditorState, NodeSelection } from "prosemirror-state";
import { canMark, canMarkAt } from "../utils/marks";
import { type ColorAttrs, type ColorKind, KINDS } from "./resolve";

type TextRange = { from: number; to: number };

/**
 * Set `kind` on the text in `range`, or the selection's, keeping the other, or take it off with null;
 * with a cursor (and no range), on what is typed next. Fails when the text already has it.
 */
const setMarkColor =
  (kind: ColorKind, value: string | null, range?: TextRange): Command =>
  (state, dispatch) => {
    const type = state.schema.marks.color;
    if (!type) return false;
    const { doc, selection } = state;
    const empty = range ? range.from === range.to : selection.empty;
    const { $from } = selection;
    const ranges = range ? [{ $from: doc.resolve(range.from), $to: doc.resolve(range.to) }] : selection.ranges;
    if (empty ? !canMarkAt($from, state.storedMarks ?? $from.marks(), type) : !ranges.some(({ $from, $to }) => canMark(doc, $from.pos, $to.pos, type)))
      return false;
    const next = (mark: Mark | undefined) => {
      const attrs = { color: null, background: null, ...mark?.attrs, [kind]: value };
      return attrs.color || attrs.background ? type.create(attrs) : null;
    };
    const same = (had: Mark | undefined, mark: Mark | null) => (mark ? !!had && mark.eq(had) : !had);
    if (empty) {
      const had = type.isInSet(state.storedMarks ?? $from.marks()) ?? undefined;
      const mark = next(had);
      if (same(had, mark)) return false;
      if (dispatch) {
        const tr = state.tr.removeStoredMark(type);
        dispatch((mark ? tr.addStoredMark(mark) : tr).scrollIntoView());
      }
      return true;
    }
    // Each run keeps its own other color: the runs that change, and what each becomes.
    const runs: { from: number; to: number; mark: Mark | null }[] = [];
    for (const { $from, $to } of ranges) {
      state.doc.nodesBetween($from.pos, $to.pos, (node, pos, parent) => {
        if (!node.isInline) return true;
        const had = type.isInSet(node.marks) ?? undefined;
        const mark = next(had);
        // Text where the mark can't go (its block, or a mark like inline code that excludes it) stays as it is.
        const takes = !mark || (!!parent?.type.allowsMarkType(type) && mark.isInSet(mark.addToSet(type.removeFromSet(node.marks))));
        if (!same(had, mark) && takes) runs.push({ from: Math.max(pos, $from.pos), to: Math.min(pos + node.nodeSize, $to.pos), mark });
        return false;
      });
    }
    if (!runs.length) return false;
    if (dispatch) {
      const tr = state.tr;
      for (const { from, to, mark } of runs) {
        if (mark) tr.addMark(from, to, mark);
        else tr.removeMark(from, to, type);
      }
      dispatch(tr.scrollIntoView());
    }
    return true;
  };

/** The selection's `kind`: the one at the cursor, or the one all of it shares; null when none or mixed. */
function markColorOf(state: EditorState, kind: ColorKind, type: MarkType | undefined): string | null {
  if (!type) return null;
  const { empty, $from, from, to } = state.selection;
  if (empty) return type.isInSet(state.storedMarks ?? $from.marks())?.attrs[kind] ?? null;
  let found: string | null | undefined;
  state.doc.nodesBetween(from, to, (node) => {
    if (!node.isText || found === null) return;
    const value: string | null = type.isInSet(node.marks)?.attrs[kind] ?? null;
    found = found === undefined || found === value ? value : null;
  });
  return found ?? null;
}

/** Color the selected text, or the text in `range`: a palette's name or a CSS color; null takes it off. */
export const setColor = (value: string | null, range?: TextRange) => setMarkColor("color", value, range);
/** Give the selected text, or the text in `range`, a background: a palette's name or a CSS color; null takes it off. */
export const setBackground = (value: string | null, range?: TextRange) => setMarkColor("background", value, range);
/** The selected text's color as stored, or null when it has none or a mix. */
export const colorOf = (state: EditorState) => markColorOf(state, "color", state.schema.marks.color);
/** The selected text's background as stored, or null when it has none or a mix. */
export const backgroundOf = (state: EditorState) => markColorOf(state, "background", state.schema.marks.color);

/** Give the selection the background `value`, or take it off when all of it has one. */
export const toggleBackground =
  (value: string): Command =>
  (state, dispatch) =>
    setBackground(backgroundOf(state) ? null : value)(state, dispatch);

/** Whether a block takes colors: `defineColor({ blocks })` gave its type the attributes. */
const takesColor = (node: Node) => "color" in node.attrs && "background" in node.attrs;

/**
 * Color the selected blocks that take colors (`defineColor({ blocks })`): `{ color }`, `{ background }`
 * or both; null takes one off. Each is the innermost such block, the one `blockColorOf` reads: a
 * paragraph in a list item, where both take colors. Fails when none would change.
 */
export const setBlockColor =
  (attrs: Partial<ColorAttrs>): Command =>
  (state, dispatch) => {
    const { from, to } = state.selection;
    const blocks: { node: Node; pos: number }[] = [];
    state.doc.nodesBetween(from, to, (node, pos) => {
      if (!takesColor(node)) return true;
      // One inside the last one found takes its place.
      const last = blocks.at(-1);
      if (last && pos < last.pos + last.node.nodeSize) blocks.pop();
      blocks.push({ node, pos });
      return true;
    });
    const changes = blocks.flatMap(({ node, pos }) =>
      KINDS.flatMap((kind) => (kind in attrs && node.attrs[kind] !== (attrs[kind] ?? null) ? [{ pos, kind, value: attrs[kind] ?? null }] : [])),
    );
    if (!changes.length) return false;
    if (dispatch) {
      const tr = state.tr;
      for (const { pos, kind, value } of changes) tr.setNodeAttribute(pos, kind, value);
      dispatch(tr);
    }
    return true;
  };

/**
 * The colors of the innermost block at the selection's start that takes them, or nulls: the selected
 * block itself under a node selection, as `setBlockColor` colors it.
 */
export function blockColorOf(state: EditorState): ColorAttrs {
  const { selection } = state;
  const colors = (node: Node) => ({ color: node.attrs.color ?? null, background: node.attrs.background ?? null });
  if (selection instanceof NodeSelection && takesColor(selection.node)) return colors(selection.node);
  const { $from } = selection;
  for (let depth = $from.depth; depth > 0; depth--) {
    const node = $from.node(depth);
    if (takesColor(node)) return colors(node);
  }
  return { color: null, background: null };
}

/**
 * Toggle a background on the selection, `defineColor`'s `highlight` (`toggleBackground(highlight)`):
 * ⌘⇧H. Move it with `toggleHighlight.bind(keys)`, or take it off with `toggleHighlight.bind([])`.
 */
export const toggleHighlight = defineCommand({ name: "toggleHighlight", keys: ["Mod-Shift-h"], priority: Priority.default });
