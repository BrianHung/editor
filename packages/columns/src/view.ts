import type { Node } from "prosemirror-model";
import type { EditorView, NodeView, ViewMutationRecord } from "prosemirror-view";
import { columnWidthOf } from "./schema";

/**
 * A column, drawn as its spec's `toDOM` draws it. A resize writes the widths it shows into the
 * column's `style` as the pointer moves, so the view ignores changes to that attribute, as
 * prosemirror-tables' `TableView` ignores its `<col>`s.
 */
export class ColumnView implements NodeView {
  dom: HTMLElement;
  contentDOM: HTMLElement;

  constructor(
    private node: Node,
    view: EditorView,
  ) {
    this.dom = this.contentDOM = view.dom.ownerDocument.createElement("div");
    this.dom.setAttribute("data-node", "column");
    this.draw(columnWidthOf(node));
  }

  update(node: Node) {
    if (node.type !== this.node.type) return false;
    if (columnWidthOf(node) !== columnWidthOf(this.node)) this.draw(columnWidthOf(node));
    this.node = node;
    return true;
  }

  private draw(width: number | null) {
    if (width === null) {
      this.dom.removeAttribute("data-width");
      this.dom.style.removeProperty("--editor-column-width");
    } else {
      this.dom.setAttribute("data-width", String(width));
      this.dom.style.setProperty("--editor-column-width", String(width));
    }
  }

  ignoreMutation(record: ViewMutationRecord) {
    return record.type === "attributes" && record.target === this.dom && record.attributeName === "style";
  }
}
