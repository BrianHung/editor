import { scrollerOf } from "@editor-components/extensions/scroller";
import type { Node } from "prosemirror-model";
import type { Decoration, NodeView, ViewMutationRecord } from "prosemirror-view";
import { hasTableHeader } from "./lines";
import type { TablePreviewSpec } from "./preview";
import { attrsReader } from "@editor-components/core";
import { editorError } from "@editor-components/core/internal";

/** Whether an element is a `<col>`, by its name, as `instanceof` can't tell one made in another window (an editor in an iframe). */
const isCol = (el: Element): el is HTMLTableColElement => el.nodeName === "COL";

/** Throws unless `value` is a cell's column widths: prosemirror-tables' check, as an assertion. */
function validColwidth(value: unknown): asserts value is readonly number[] | null {
  if (value !== null && !(Array.isArray(value) && value.every((width) => typeof width === "number")))
    throw editorError("table/invalid-colwidth", "colwidth must be null or an array of numbers", { kind: TypeError });
}

/** A cell's attributes, as prosemirror-tables' `tableNodes` declares them. */
const cellAttrsOf = attrsReader({
  colspan: { default: 1, validate: "number" },
  rowspan: { default: 1, validate: "number" },
  colwidth: { default: null, validate: validColwidth },
});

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
    width += cellAttrsOf(cell).colspan;
  });
  // A previewed resize's columns: the ones it removes leave, the ones it adds come at the stylesheet's width.
  const keep = width + Math.min(preview, 0);
  let at = 0;
  row.forEach((cell) => {
    const { colspan, colwidth } = cellAttrsOf(cell);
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

/**
 * A table in its scroll area, `<div data-node="table">`, whose header row, with `sticky`, stays at
 * the top as the table scrolls under it.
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
    const on = this.sticky && hasTableHeader(this.node, "row");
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
