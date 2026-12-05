import { defineKeymap, defineMarks, union } from "@editor-components/core";
import type { MarkType } from "prosemirror-model";
import type { Command, EditorState } from "prosemirror-state";

/**
 * The colors text and highlights take, by name. A name, not a value, is stored, so each theme (light,
 * dark, a look) draws it with its own `--editor-color-<name>` and `--editor-highlight-<name>`, and a
 * menu can say it aloud.
 */
export const COLORS = ["gray", "brown", "orange", "yellow", "green", "blue", "purple", "pink", "red"] as const;
export type ColorName = (typeof COLORS)[number];

const isColor = (value: unknown): value is ColorName => typeof value === "string" && (COLORS as readonly string[]).includes(value);

/** Put `type` with `color` on the selection, or take it off with null; with a cursor, on what is typed next. */
const setColorMark =
  (name: string, color: string | null): Command =>
  (state, dispatch) => {
    const type = state.schema.marks[name];
    if (!type) return false;
    const { empty, ranges } = state.selection;
    if (dispatch) {
      const tr = state.tr;
      if (empty) {
        tr.removeStoredMark(type);
        if (color) tr.addStoredMark(type.create({ color }));
      } else {
        for (const { $from, $to } of ranges) {
          tr.removeMark($from.pos, $to.pos, type);
          if (color) tr.addMark($from.pos, $to.pos, type.create({ color }));
        }
      }
      dispatch(tr.scrollIntoView());
    }
    return true;
  };

/** The color of `type` on the selection: the one at the cursor, or the one all of it shares; null when none or mixed. */
function colorOf(state: EditorState, type: MarkType | undefined): string | null {
  if (!type) return null;
  const { empty, $from, from, to } = state.selection;
  if (empty) return type.isInSet(state.storedMarks ?? $from.marks())?.attrs.color ?? null;
  let color: string | null | undefined;
  state.doc.nodesBetween(from, to, (node) => {
    if (!node.isText || color === null) return;
    const value: string | null = type.isInSet(node.marks)?.attrs.color ?? null;
    color = color === undefined || color === value ? value : null;
  });
  return color ?? null;
}

/** Color the selected text, or take its color off with null. */
export const setTextColor = (color: ColorName | (string & {}) | null) => setColorMark("text_color", color);
/** Highlight the selected text in a color, or take the highlight off with null. */
export const setHighlight = (color: ColorName | (string & {}) | null) => setColorMark("highlight", color);
/** The selected text's color, or null. */
export const textColorOf = (state: EditorState) => colorOf(state, state.schema.marks.text_color);
/** The selected text's highlight, or null. */
export const highlightOf = (state: EditorState) => colorOf(state, state.schema.marks.highlight);

/** Highlight in `color`, or take the highlight off when all of the selection has one. */
export const toggleHighlight =
  (color: string = "yellow"): Command =>
  (state, dispatch) =>
    setHighlight(highlightOf(state) ? null : color)(state, dispatch);

/** Options for `defineColor`. */
export interface ColorOptions {
  /** The key that toggles a highlight. Default ⌘⇧H. */
  highlightKey?: string;
  /** The highlight it gives. Default yellow. */
  highlightColor?: string;
}

/**
 * Text colors and highlights, by name (`COLORS`): `text_color` and `highlight` marks, drawn as
 * `<span data-text-color>` and `<mark data-color>`. ⌘⇧H highlights; `setTextColor` and
 * `setHighlight` do the rest. A pasted `<mark>` is a yellow highlight.
 */
export function defineColor({ highlightKey = "Mod-Shift-h", highlightColor = "yellow" }: ColorOptions = {}) {
  return union(
    defineMarks({
      text_color: {
        attrs: { color: { validate: "string" } },
        parseDOM: [{ tag: "span[data-text-color]", getAttrs: (dom) => ({ color: (dom as HTMLElement).dataset.textColor }) }],
        toDOM: (mark) => ["span", { "data-text-color": mark.attrs.color }, 0],
      },
      highlight: {
        attrs: { color: { default: "yellow", validate: "string" } },
        parseDOM: [
          {
            tag: "mark",
            getAttrs: (dom) => {
              const color = (dom as HTMLElement).dataset.color;
              return { color: isColor(color) ? color : "yellow" };
            },
          },
        ],
        toDOM: (mark) => ["mark", { "data-color": mark.attrs.color }, 0],
      },
    }),
    defineKeymap({ [highlightKey]: toggleHighlight(highlightColor) }),
  );
}
