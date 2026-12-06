import type { Node } from "prosemirror-model";
import type { NodeView, ViewMutationRecord } from "prosemirror-view";

/**
 * Write a resized column's width onto its `<col>`, in pixels. Any other column is the stylesheet's
 * (`--editor-table-column-width`); with `table-layout: fixed` a table is at least as wide as its
 * columns, so a table wider than its column overflows into its scroll area rather than squeezing them.
 */
export function writeColumns(node: Node, colgroup: HTMLTableColElement, table: HTMLTableElement) {
  const row = node.firstChild;
  if (!row) return;
  let col = colgroup.firstElementChild as HTMLElement | null;
  row.forEach((cell) => {
    const { colspan, colwidth } = cell.attrs as { colspan: number; colwidth: number[] | null };
    for (let i = 0; i < colspan; i++) {
      const width = colwidth?.[i];
      const css = width ? `${width}px` : "";
      if (!col) col = colgroup.appendChild(document.createElement("col"));
      if (col.style.width !== css) col.style.width = css;
      col = col.nextElementSibling as HTMLElement | null;
    }
  });
  while (col) {
    const next = col.nextElementSibling as HTMLElement | null;
    col.remove();
    col = next;
  }
  // A resize in progress sizes the table; once it's in the document, the stylesheet does again.
  table.style.width = "";
  table.style.minWidth = "";
}

/**
 * A table in its scroll area: `<div data-table>` around the `<table>`, which a page's layout lets
 * reach past the text column, scrolling sideways when the table is wider than the page.
 */
export class TableView implements NodeView {
  dom: HTMLElement;
  contentDOM: HTMLElement;
  private table: HTMLTableElement;
  private colgroup: HTMLTableColElement;

  constructor(private node: Node) {
    this.dom = document.createElement("div");
    this.dom.setAttribute("data-table", "");
    this.table = this.dom.appendChild(document.createElement("table"));
    this.colgroup = this.table.appendChild(document.createElement("colgroup"));
    writeColumns(node, this.colgroup, this.table);
    this.contentDOM = this.table.appendChild(document.createElement("tbody"));
  }

  update(node: Node) {
    if (node.type !== this.node.type) return false;
    this.node = node;
    writeColumns(node, this.colgroup, this.table);
    return true;
  }

  ignoreMutation(record: ViewMutationRecord) {
    return record.type === "attributes" && (record.target === this.table || this.colgroup.contains(record.target));
  }
}
