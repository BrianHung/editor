import { attrsReader } from "@editor-components/core";
import type { AttributeSpec, DOMOutputSpec, Node, NodeSpec } from "prosemirror-model";

const columnAttrs = { width: { default: null, validate: "number|null" } } as const satisfies Record<string, AttributeSpec>;
const columnAttrsOf = attrsReader(columnAttrs);

/** A column's share of its row, or `null` for an equal share. */
export const columnWidthOf = (column: Node): number | null => columnAttrsOf(column).width;

/** A width from `data-width`: a share of the row between 0 and 1, or `null` for an equal share. */
function widthOf(dom: HTMLElement): number | null {
  const width = Number.parseFloat(dom.getAttribute("data-width") ?? "");
  return Number.isFinite(width) && width > 0 && width <= 1 ? width : null;
}

/**
 * Blocks side by side: a row of two or more `column`s. In HTML it is `<div data-node="column_list">`.
 * A row left with one column is unwrapped, so its blocks stand on the page again.
 */
export const columnList: NodeSpec = {
  group: "block",
  content: "column+",
  defining: true,
  parseDOM: [{ tag: "div[data-node=column_list]" }],
  toDOM: (): DOMOutputSpec => ["div", { "data-node": "column_list" }, 0],
};

/**
 * One column of a `column_list`, holding blocks. `width` is its share of the row, between 0 and 1,
 * or `null` for an equal share. In HTML it is `<div data-node="column" data-width="0.5">`, with the share
 * in `--editor-column-width` for the stylesheet.
 */
export const column: NodeSpec = {
  content: "block+",
  // Its blocks stay in it: Backspace and Delete don't join across columns on their own.
  isolating: true,
  selectable: false,
  attrs: columnAttrs,
  parseDOM: [{ tag: "div[data-node=column]", getAttrs: (dom) => ({ width: widthOf(dom) }) }],
  toDOM: (node): DOMOutputSpec => {
    const width = columnWidthOf(node);
    return [
      "div",
      width === null ? { "data-node": "column" } : { "data-node": "column", "data-width": String(width), style: `--editor-column-width: ${width}` },
      0,
    ];
  },
};
