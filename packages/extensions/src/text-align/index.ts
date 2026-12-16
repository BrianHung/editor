import { defineKeymap, defineNodeAttr, union } from "@editor-components/core";
import type { Node, NodeType } from "prosemirror-model";
import type { Command, EditorState } from "prosemirror-state";

const ALIGNMENTS = ["left", "center", "right", "justify"] as const;
export type Alignment = (typeof ALIGNMENTS)[number];

const isAlignment = (value: unknown): value is Alignment => ALIGNMENTS.some((alignment) => alignment === value);

/** A textblock's alignment, or null at the start, as text reads, and for a block that takes none. */
const alignmentOf = (node: Node): Alignment | null => (isAlignment(node.attrs.align) ? node.attrs.align : null);

/** Options for `defineTextAlign`. */
export interface TextAlignOptions {
  /** The textblocks that can be aligned. Default paragraphs and headings. */
  types?: readonly string[] | undefined;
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
        if (alignmentOf(node) !== align) changed.push(pos);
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
export const textAlignOf = (state: EditorState): Alignment | null => alignmentOf(state.selection.$from.parent);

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
