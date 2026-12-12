import { defineCommand, Priority } from "@editor-components/core";
import type { Mark, MarkType, Node } from "prosemirror-model";
import type { Command, EditorState, SelectionRange } from "prosemirror-state";
import { type ColorAttrs, type ColorKind, KINDS } from "./resolve";

/** Whether `type` can go on some of the text in `ranges`, or at a cursor among them: prosemirror-commands' `markApplies`. */
function markApplies(doc: Node, ranges: readonly SelectionRange[], type: MarkType): boolean {
  return ranges.some(({ $from, $to }) => {
    let can = $from.depth === 0 && doc.inlineContent && doc.type.allowsMarkType(type);
    doc.nodesBetween($from.pos, $to.pos, (node) => {
      if (can) return false;
      can = node.inlineContent && node.type.allowsMarkType(type);
    });
    return can;
  });
}

/** Set `kind` on the selection's text, keeping the other, or take it off with null; with a cursor, on what is typed next. */
const setMarkColor =
  (kind: ColorKind, value: string | null): Command =>
  (state, dispatch) => {
    const type = state.schema.marks.color;
    if (!type || !markApplies(state.doc, state.selection.ranges, type)) return false;
    const next = (mark: Mark | undefined) => {
      const attrs = { color: null, background: null, ...mark?.attrs, [kind]: value };
      return attrs.color || attrs.background ? type.create(attrs) : null;
    };
    const { empty, $from, ranges } = state.selection;
    if (dispatch) {
      const tr = state.tr;
      if (empty) {
        const mark = next(type.isInSet(state.storedMarks ?? $from.marks()) ?? undefined);
        tr.removeStoredMark(type);
        if (mark) tr.addStoredMark(mark);
      } else {
        for (const { $from, $to } of ranges) {
          // Each run keeps its own other color.
          state.doc.nodesBetween($from.pos, $to.pos, (node, pos) => {
            if (!node.isInline) return true;
            const from = Math.max(pos, $from.pos);
            const to = Math.min(pos + node.nodeSize, $to.pos);
            const mark = next(type.isInSet(node.marks) ?? undefined);
            tr.removeMark(from, to, type);
            if (mark) tr.addMark(from, to, mark);
            return false;
          });
        }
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

/** Color the selected text: a palette's name or a CSS color; null takes it off. */
export const setColor = (value: string | null) => setMarkColor("color", value);
/** Give the selected text a background: a palette's name or a CSS color; null takes it off. */
export const setBackground = (value: string | null) => setMarkColor("background", value);
/** The selected text's color as stored, or null when it has none or a mix. */
export const colorOf = (state: EditorState) => markColorOf(state, "color", state.schema.marks.color);
/** The selected text's background as stored, or null when it has none or a mix. */
export const backgroundOf = (state: EditorState) => markColorOf(state, "background", state.schema.marks.color);

/** Give the selection the background `value`, or take it off when all of it has one. */
export const toggleBackground =
  (value: string): Command =>
  (state, dispatch) =>
    setBackground(backgroundOf(state) ? null : value)(state, dispatch);

/** Color the selected blocks that take colors (`defineColor({ blocks })`): `{ color }`, `{ background }` or both; null takes one off. */
export const setBlockColor =
  (attrs: Partial<ColorAttrs>): Command =>
  (state, dispatch) => {
    const { from, to } = state.selection;
    const blocks: number[] = [];
    state.doc.nodesBetween(from, to, (node, pos) => {
      if (!("color" in node.attrs && "background" in node.attrs)) return true;
      blocks.push(pos);
      return false;
    });
    if (!blocks.length) return false;
    if (dispatch) {
      const tr = state.tr;
      for (const pos of blocks) {
        const node = state.doc.nodeAt(pos);
        for (const kind of KINDS) if (node && kind in attrs && node.attrs[kind] !== attrs[kind]) tr.setNodeAttribute(pos, kind, attrs[kind] ?? null);
      }
      dispatch(tr);
    }
    return true;
  };

/** The colors of the innermost block at the selection's start that takes them, or nulls. */
export function blockColorOf(state: EditorState): ColorAttrs {
  const { $from } = state.selection;
  for (let depth = $from.depth; depth > 0; depth--) {
    const { attrs } = $from.node(depth);
    if ("color" in attrs && "background" in attrs) return { color: attrs.color ?? null, background: attrs.background ?? null };
  }
  return { color: null, background: null };
}

/**
 * Toggle a background on the selection, `defineColor`'s `highlight` (`toggleBackground(highlight)`):
 * ⌘⇧H. Move it with `toggleHighlight.bind(keys)`, or take it off with `toggleHighlight.bind([])`.
 */
export const toggleHighlight = defineCommand({ name: "toggleHighlight", keys: ["Mod-Shift-h"], priority: Priority.default });
