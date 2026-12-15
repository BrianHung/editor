import { defineKeymap, defineNodeAttr, union } from "@editor-components/core";
import type { NodeType } from "prosemirror-model";
import type { Command, EditorState } from "prosemirror-state";

const ALIGNMENTS = ["left", "center", "right", "justify"] as const;
export type Alignment = (typeof ALIGNMENTS)[number];

const isAlignment = (value: unknown): value is Alignment => ALIGNMENTS.some((alignment) => alignment === value);

/** Options for `defineTextAlign`. */
export interface TextAlignOptions {
  /** The textblocks that can be aligned. Default paragraphs and headings. */
  types?: readonly string[];
}

/**
 * Align the selected textblocks, or put them back to the start with null. Where they are aligned so
 * already it still applies, dispatching nothing, so its keys (⌘⇧R) never reach the browser.
 */
export const setTextAlign =
  (align: Alignment | null): Command =>
  (state, dispatch) => {
    const { from, to } = state.selection;
    let applies = false;
    const changed: number[] = [];
    state.doc.nodesBetween(from, to, (node, pos) => {
      if (!node.isTextblock) return true;
      if ("align" in node.attrs) {
        applies = true;
        if (node.attrs.align !== align) changed.push(pos);
      }
      return false;
    });
    if (!applies) return false;
    if (dispatch && changed.length) {
      const tr = state.tr;
      for (const pos of changed) tr.setNodeAttribute(pos, "align", align);
      dispatch(tr);
    }
    return true;
  };

/** The alignment of the textblock the selection starts in: null for the start, as text reads. */
export const textAlignOf = (state: EditorState): Alignment | null => {
  const align = state.selection.$from.parent.attrs.align;
  return isAlignment(align) ? align : null;
};

/**
 * Left, center, right and justified paragraphs and headings: an `align` attribute, written as
 * `text-align`. ⌘⇧L, ⌘⇧E, ⌘⇧R and ⌘⇧J set it, and `setTextAlign(null)` clears it.
 */
export function defineTextAlign({ types = ["paragraph", "heading"] }: TextAlignOptions = {}) {
  return union(
    defineNodeAttr({
      type: (type: NodeType) => types.includes(type.name),
      attr: "align",
      default: null,
      toDOM: (value) => (isAlignment(value) ? { style: `text-align: ${value}` } : null),
      parseDOM: (dom) => (isAlignment(dom.style.textAlign) ? dom.style.textAlign : null),
    }),
    defineKeymap({
      "Mod-Shift-l": setTextAlign("left"),
      "Mod-Shift-e": setTextAlign("center"),
      "Mod-Shift-r": setTextAlign("right"),
      "Mod-Shift-j": setTextAlign("justify"),
    }),
  );
}
