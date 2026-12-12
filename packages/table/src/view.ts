import { scrollerOf } from "@editor-components/extensions/scroller";
import type { Node } from "prosemirror-model";
import type { Decoration, NodeView, ViewMutationRecord } from "prosemirror-view";
import type { TablePreviewSpec } from "./preview";

/** Whether an element is a `<col>`, by its name, as `instanceof` can't tell one made in another window (an editor in an iframe). */
const isCol = (el: Element): el is HTMLTableColElement => el.nodeName === "COL";

/**
 * Write a resized column's width onto its `<col>`, in pixels. Any other column is the stylesheet's
 * (`--editor-table-column-width`); with `table-layout: fixed` a table is at least as wide as its
 * columns, so a table wider than its column overflows into its scroll area rather than squeezing them.
 */
function writeColumns(node: Node, colgroup: HTMLTableColElement, table: HTMLTableElement, preview = 0) {
  const row = node.firstChild;
  if (!row) return;
  const cols = [...colgroup.children].filter(isCol);
  let width = 0;
  row.forEach((cell) => {
    const colspan: number = cell.attrs.colspan;
    width += colspan;
  });
  // A previewed resize's columns: the ones it removes leave, the ones it adds come at the stylesheet's width.
  const keep = width + Math.min(preview, 0);
  let at = 0;
  row.forEach((cell) => {
    const colspan: number = cell.attrs.colspan;
    const colwidth: readonly number[] | null = cell.attrs.colwidth;
    for (let i = 0; i < colspan && at < keep; i++, at++) {
      const width = colwidth?.[i];
      const css = width ? `${width}px` : "";
      const col = cols[at] ?? colgroup.appendChild(colgroup.ownerDocument.createElement("col"));
      if (col.style.width !== css) col.style.width = css;
    }
  });
  for (let i = 0; i < preview; i++, at++) {
    const col = cols[at] ?? colgroup.appendChild(colgroup.ownerDocument.createElement("col"));
    if (col.style.width) col.style.width = "";
  }
  for (const col of cols.slice(at)) col.remove();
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

/**
 * A table in its scroll area: `<div data-node="table">` around the `<table>`, which a page's layout lets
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
    private readonly sticky: boolean,
    ownerDocument: Document,
  ) {
    this.dom = ownerDocument.createElement("div");
    this.dom.setAttribute("data-node", "table");
    this.table = this.dom.appendChild(ownerDocument.createElement("table"));
    this.colgroup = this.table.appendChild(ownerDocument.createElement("colgroup"));
    writeColumns(node, this.colgroup, this.table);
    this.contentDOM = this.table.appendChild(ownerDocument.createElement("tbody"));
    this.watch();
  }

  update(node: Node, decorations: readonly Decoration[] = []) {
    if (node.type !== this.node.type) return false;
    this.node = node;
    const preview: TablePreviewSpec | undefined = decorations.find((d) => d.spec.tablePreview)?.spec;
    writeColumns(node, this.colgroup, this.table, preview?.tablePreview.column ?? 0);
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
      this.stopWatching();
      this.place(0);
    }
  }

  /** Stop following scrolling, and drop a measure already asked for, so the next watch asks again. */
  private stopWatching() {
    const win = this.dom.ownerDocument.defaultView;
    win?.removeEventListener("scroll", this.schedule, { capture: true });
    win?.removeEventListener("resize", this.schedule);
    win?.cancelAnimationFrame(this.frame);
    this.frame = 0;
  }

  private schedule = () => {
    const win = this.dom.ownerDocument.defaultView;
    if (this.frame || !win) return;
    this.frame = win.requestAnimationFrame(() => {
      this.frame = 0;
      this.measure();
    });
  };

  private measure() {
    const row = this.contentDOM.firstElementChild;
    if (!this.listening || !row || !this.dom.isConnected) return this.place(0);
    const box = scrollerOf(this.dom);
    const inset = Number.parseFloat(this.dom.ownerDocument.defaultView?.getComputedStyle(this.dom).getPropertyValue("--editor-table-sticky-top") ?? "") || 0;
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
    this.stopWatching();
  }
}
