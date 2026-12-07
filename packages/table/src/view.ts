import type { Node } from "prosemirror-model";
import type { NodeView, ViewMutationRecord } from "prosemirror-view";

/**
 * Write a resized column's width onto its `<col>`, in pixels. Any other column is the stylesheet's
 * (`--editor-table-column-width`); with `table-layout: fixed` a table is at least as wide as its
 * columns, so a table wider than its column overflows into its scroll area rather than squeezing them.
 */
function writeColumns(node: Node, colgroup: HTMLTableColElement, table: HTMLTableElement) {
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

/** Whether the table's first row is prosemirror-tables' header row: every cell in it a header cell. */
const hasHeaderRow = (node: Node) => {
  const row = node.firstChild;
  if (!row?.childCount) return false;
  let header = true;
  row.forEach((cell) => {
    if (cell.type.spec.tableRole !== "header_cell") header = false;
  });
  return header;
};

/** The nearest ancestor that scrolls vertically, or null for the window. */
function scrollParent(el: Element): Element | null {
  for (let at = el.parentElement; at; at = at.parentElement) {
    const { overflowY } = getComputedStyle(at);
    if (overflowY === "auto" || overflowY === "scroll" || overflowY === "overlay") return at;
  }
  return null;
}

/**
 * A table in its scroll area: `<div data-table>` around the `<table>`, which a page's layout lets
 * reach past the text column, scrolling sideways when the table is wider than the page.
 *
 * With `sticky`, a header row stays at the top of the box the page scrolls in (or of the window, when
 * that box is partly out of view) while the rest of the table passes under it: the scroll area clips
 * sideways, so CSS's `position: sticky` can't, and the view moves the row instead, by `--editor-table-header-offset` (and `data-stuck` on the table
 * while it is moved). `--editor-table-sticky-top` keeps it below a bar of the app's own.
 */
export class TableView implements NodeView {
  dom: HTMLElement;
  contentDOM: HTMLElement;
  private table: HTMLTableElement;
  private colgroup: HTMLTableColElement;
  private frame = 0;
  private listening = false;

  constructor(
    private node: Node,
    private readonly sticky = false,
  ) {
    this.dom = document.createElement("div");
    this.dom.setAttribute("data-table", "");
    this.table = this.dom.appendChild(document.createElement("table"));
    this.colgroup = this.table.appendChild(document.createElement("colgroup"));
    writeColumns(node, this.colgroup, this.table);
    this.contentDOM = this.table.appendChild(document.createElement("tbody"));
    this.watch();
  }

  update(node: Node) {
    if (node.type !== this.node.type) return false;
    this.node = node;
    writeColumns(node, this.colgroup, this.table);
    this.watch();
    if (this.listening) this.schedule();
    return true;
  }

  /** Follow scrolling while the table has a header row to keep in view. */
  private watch() {
    const on = this.sticky && hasHeaderRow(this.node);
    if (on === this.listening) return;
    this.listening = on;
    const win = this.dom.ownerDocument.defaultView;
    if (on) {
      win?.addEventListener("scroll", this.schedule, { capture: true, passive: true });
      win?.addEventListener("resize", this.schedule, { passive: true });
      this.schedule();
    } else {
      this.destroy();
      this.place(0);
    }
  }

  private schedule = () => {
    if (this.frame) return;
    this.frame = requestAnimationFrame(() => {
      this.frame = 0;
      this.measure();
    });
  };

  private measure() {
    const row = this.contentDOM.firstElementChild as HTMLElement | null;
    if (!this.listening || !row || !this.dom.isConnected) return this.place(0);
    const box = scrollParent(this.dom);
    const inset = Number.parseFloat(getComputedStyle(this.dom).getPropertyValue("--editor-table-sticky-top")) || 0;
    // The box's top, or the window's when the box itself has scrolled partly out of view.
    const top = Math.max(box ? box.getBoundingClientRect().top : 0, 0) + inset;
    const rect = this.table.getBoundingClientRect();
    const room = rect.height - row.getBoundingClientRect().height;
    this.place(Math.max(0, Math.min(top - rect.top, room)));
  }

  private place(offset: number) {
    const value = offset > 0 ? `${Math.round(offset)}px` : "";
    if (this.table.style.getPropertyValue("--editor-table-header-offset") === value) return;
    if (value) {
      this.table.style.setProperty("--editor-table-header-offset", value);
      this.table.setAttribute("data-stuck", "");
    } else {
      this.table.style.removeProperty("--editor-table-header-offset");
      this.table.removeAttribute("data-stuck");
    }
  }

  ignoreMutation(record: ViewMutationRecord) {
    return record.type === "attributes" && (record.target === this.table || this.colgroup.contains(record.target));
  }

  destroy() {
    const win = this.dom.ownerDocument.defaultView;
    win?.removeEventListener("scroll", this.schedule, { capture: true });
    win?.removeEventListener("resize", this.schedule);
    cancelAnimationFrame(this.frame);
  }
}
