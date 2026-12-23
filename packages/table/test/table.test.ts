import { type Tagged, tagged, stateOf } from "@editor-components/test-utils";
import { createState, type Extension, nodeAttr, nodeSpecs, plugin, Prec, union } from "@editor-components/core";
import { basicSetup } from "@editor-components/basic";
import { history } from "@editor-components/extensions/history";
import { Plugin, TextSelection } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import { afterEach, expect, test, vi } from "vitest";
import { TableMap } from "prosemirror-tables";
import { type TableLine, table } from "../src";

const b = tagged(basicSetup());

let view: EditorView | undefined;
afterEach(() => {
  view?.destroy();
  vi.useRealTimers();
});

function setup(extension: Extension, content?: string | Tagged) {
  view = new EditorView(document.createElement("div"), { state: createState(extension, { content }) });
  const v = view;
  const press = (combo: string) => {
    const parts = combo.split("-");
    const key = parts.pop()!;
    const event = new KeyboardEvent("keydown", { key, ctrlKey: parts.includes("Mod"), shiftKey: parts.includes("Shift"), cancelable: true });
    return !!v.someProp("handleKeyDown", (f) => f(v, event));
  };
  const type = (text: string) => v.dispatch(v.state.tr.insertText(text));
  return { view: v, press, type, doc: () => v.state.doc.toString() };
}

/** Paste `html` into `view`: jsdom has no ClipboardEvent, so a paste event with the data on it, as the view reads one. */
function pasteHTML(view: EditorView, html: string) {
  const event = new Event("paste", { bubbles: true, cancelable: true });
  const clipboardData = { getData: (type: string) => (type === "text/html" ? html : ""), types: ["text/html"], files: [], items: [] };
  Object.defineProperty(event, "clipboardData", { value: clipboardData });
  view.dom.dispatchEvent(event);
}

// After the basic set, as an app adds it: the table's keys still come before the lists' Tab.
const page = (content?: string | Tagged) => setup(union(basicSetup(), table()), content);

const grid = (rows: string[][]) => `<table>${rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join("")}</tr>`).join("")}</table>`;
/** Each row's cells, a header cell written `#text`. */
const cells = (view: EditorView) => {
  const out: string[][] = [];
  view.state.doc.firstChild!.forEach((row) => {
    const line: string[] = [];
    row.forEach((cell) => {
      line.push(`${cell.type.name === "table_header" ? "#" : ""}${cell.textContent}`);
    });
    out.push(line);
  });
  return out;
};

/** Marks each new cell, after the change that made it, as block ids do. */
const marksCells = union(
  nodeAttr.of({ type: "table_cell", attr: "seen", default: false }),
  plugin.of(
    new Plugin({
      appendTransaction: (_trs, _old, state) => {
        const tr = state.tr;
        state.doc.descendants((node, pos) => {
          if (node.type.name === "table_cell" && !node.attrs.seen) tr.setNodeAttribute(pos, "seen", true);
        });
        return tr.docChanged ? tr : null;
      },
    }),
  ),
);

/** The menu's commands on a line, by name. */
const lineCommands = {
  before: (line: TableLine) => table.insertLineAt(0, line, "before"),
  after: (line: TableLine) => table.insertLineAt(0, line, "after"),
  duplicate: (line: TableLine) => table.duplicateLineAt(0, line),
  clear: (line: TableLine) => table.clearLineAt(0, line),
  delete: (line: TableLine) => table.removeLineAt(0, line),
};

test("Tab in the last cell adds a row in one undo step", () => {
  // Tab in a table's last cell adds a row and moves into it, as one undo step, beside a plugin that changes new cells
  const { view, type, press } = setup(union(basicSetup(), table(), marksCells), grid([["a", "b"]]));
  view.dispatch(history.isolate(view.state.tr.setSelection(TextSelection.create(view.state.doc, 6))));
  press("Tab");
  type("new");
  expect(cells(view)).toEqual([
    ["a", "b"],
    ["new", ""],
  ]);
  press("Mod-z");
  press("Mod-z");
  expect(cells(view)).toEqual([["a", "b"]]);
});

test("insertTable replaces an empty line, never above a title", () => {
  // insertTable takes an empty line's place, goes beside a line in a list item, and never before a page's title
  const { view, doc } = page(b.doc(b.p()));
  table.insert({ rows: 1, columns: 2, headerRow: true })(view.state, view.dispatch);
  expect(doc()).toBe("doc(table(table_row(table_header, table_header)))");
  view.destroy();

  const list = page(b.doc(b.ul(b.li(b.p("a")))));
  list.view.dispatch(list.view.state.tr.setSelection(TextSelection.create(list.view.state.doc, 4)));
  table.insert({ rows: 1, columns: 1 })(list.view.state, list.view.dispatch);
  expect(list.doc()).toBe('doc(bullet_list(list_item(paragraph("a"), table(table_row(table_cell)))))');
  list.view.destroy();

  const titled = setup(
    union(
      basicSetup(),
      table(),
      Prec.high(nodeSpecs.of({ doc: { content: "title block+" } })),
      nodeSpecs.of({ title: { content: "text*", marks: "", toDOM: () => ["h1", 0] } }),
    ),
  );
  titled.view.dispatch(titled.view.state.tr.setSelection(TextSelection.create(titled.view.state.doc, 1)));
  expect(table.insert({ rows: 3, columns: 3 })(titled.view.state, titled.view.dispatch)).toBe(true);
  expect(titled.view.state.doc.child(1).type.name).toBe("table");
});

test("headers are table_header cells written as <th>", () => {
  // headers are prosemirror-tables' table_header cells, written <th>; turning the row off keeps a header column's corner
  const { view } = page(
    grid([
      ["a", "b"],
      ["c", "d"],
    ]),
  );
  table.toggleHeaderAt(0, "column")(view.state, view.dispatch);
  table.toggleHeaderAt(0, "row")(view.state, view.dispatch);
  expect(cells(view)).toEqual([
    ["#a", "#b"],
    ["#c", "d"],
  ]);
  const html = new XMLSerializer().serializeToString(view.dom);
  expect(html).toContain("<th>");
  table.toggleHeaderAt(0, "row")(view.state, view.dispatch);
  expect(cells(view)).toEqual([
    ["#a", "b"],
    ["#c", "d"],
  ]);
});

test("a header row stays first", () => {
  // a header row stays first: nothing is inserted or moved above it, and a row inserted below it is a body row
  const { view } = page("<table><tr><th>h</th></tr><tr><td>a</td></tr><tr><td>b</td></tr></table>");
  expect(table.insertLineAt(0, { axis: "row", index: 0 }, "before")(view.state)).toBe(false);
  expect(table.moveLineAt(0, { axis: "row", index: 2 }, 0)(view.state)).toBe(false);
  expect(table.moveLineAt(0, { axis: "row", index: 0 }, 1)(view.state)).toBe(false);
  table.insertLineAt(0, { axis: "row", index: 0 }, "after")(view.state, view.dispatch);
  table.moveLineAt(0, { axis: "row", index: 3 }, 1)(view.state, view.dispatch);
  expect(cells(view)).toEqual([["#h"], ["b"], [""], ["a"]]);
});

test("row and column actions are each one undo step", () => {
  // row and column actions are each one undo step, and a duplicate beside merged cells goes after their span
  const { view, press } = page(
    grid([
      ["a", "b"],
      ["c", "d"],
    ]),
  );
  const run = (axis: "row" | "column", index: number, action: keyof typeof lineCommands) => lineCommands[action]({ axis, index })(view.state, view.dispatch);
  run("row", 0, "duplicate");
  run("column", 0, "clear");
  run("row", 1, "delete");
  expect(cells(view)).toEqual([
    ["", "b"],
    ["", "d"],
  ]);
  expect(run("row", 0, "delete") && run("row", 0, "delete")).toBe(false);
  press("Mod-z");
  press("Mod-z");
  expect(cells(view)).toEqual([
    ["", "b"],
    ["", "b"],
    ["", "d"],
  ]);
  view.destroy();

  const merged = page('<table><tr><td colspan="2">ab</td><td>c</td></tr><tr><td>d</td><td>e</td><td>f</td></tr></table>');
  table.duplicateLineAt(0, { axis: "column", index: 0 })(merged.view.state, merged.view.dispatch);
  expect(merged.view.state.doc.firstChild!.textContent).toBe("ababcdedf");
});

test("a duplicate under a merged cell leaves its place empty", () => {
  // a duplicate under a merged cell copies each cell into its own column, leaving the merged cell's place empty
  const { view } = page('<table><tr><td>a</td><td rowspan="2">b</td><td>c</td></tr><tr><td>d</td><td>e</td></tr></table>');
  table.duplicateLineAt(0, { axis: "row", index: 1 })(view.state, view.dispatch);
  expect(cells(view)).toEqual([
    ["a", "b", "c"],
    ["d", "e"],
    ["d", "", "e"],
  ]);
  view.destroy();
  const wide = page('<table><tr><td>a</td><td>b</td></tr><tr><td colspan="2">c</td></tr><tr><td>d</td><td>e</td></tr></table>');
  table.duplicateLineAt(0, { axis: "column", index: 1 })(wide.view.state, wide.view.dispatch);
  expect(cells(wide.view)).toEqual([
    ["a", "b", "b"],
    ["c", ""],
    ["d", "e", "e"],
  ]);
});

test("a line through a merged cell covers its whole span", () => {
  // a line with a merged cell in its middle covers the cell's whole span, so a duplicate goes after it
  const { view } = page('<table><tr><td>a</td><td rowspan="2">b</td><td>c</td></tr><tr><td>d</td><td>e</td></tr></table>');
  table.duplicateLineAt(0, { axis: "row", index: 0 })(view.state, view.dispatch);
  expect(cells(view)).toEqual([
    ["a", "b", "c"],
    ["d", "e"],
    ["a", "b", "c"],
  ]);
  view.destroy();
  const wide = page('<table><tr><td>a</td><td>b</td></tr><tr><td colspan="2">c</td></tr><tr><td>d</td><td>e</td></tr></table>');
  table.duplicateLineAt(0, { axis: "column", index: 0 })(wide.view.state, wide.view.dispatch);
  expect(cells(wide.view)).toEqual([
    ["a", "b", "a"],
    ["c", "c"],
    ["d", "e", "d"],
  ]);
});

test("a moved line is its own undo step", () => {
  const { view, press, type } = page(grid([["a"], ["b"]]));
  view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 4)));
  type("x");
  table.moveLineAt(0, { axis: "row", index: 0 }, 1)(view.state, view.dispatch);
  expect(cells(view)).toEqual([["b"], ["ax"]]);
  press("Mod-z");
  expect(cells(view)).toEqual([["ax"], ["b"]]);
});

test("resizeTable grows in one step, shrinks only empty lines", () => {
  // resizeTable adds rows and columns in one undo step, and removes only empty lines from the end
  const { view, press } = page(
    grid([
      ["a", ""],
      ["b", ""],
      ["", ""],
    ]),
  );
  view.dispatch(history.isolate(view.state.tr));
  expect(table.resizeAt(0, { row: 1, column: 2 })(view.state, view.dispatch)).toBe(true);
  expect(cells(view).map((r) => r.length)).toEqual([4, 4, 4, 4]);
  press("Mod-z");
  expect(cells(view).length).toBe(3);
  table.resizeAt(0, { row: -5, column: -5 })(view.state, view.dispatch);
  expect(cells(view)).toEqual([["a"], ["b"]]);
  expect(table.resizeAt(0, { column: -1 })(view.state)).toBe(false);
});

test("→ at a final table's end adds a paragraph after it", () => {
  // → at the end of a table that ends the page makes a paragraph after it; exitTable moves to a block that follows
  const { view, press, type, doc } = page(grid([["a", "b"]]));
  const end = view.state.doc.firstChild!.nodeSize - 3;
  view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, end)));
  expect(press("ArrowRight")).toBe(true);
  type("after");
  expect(doc()).toBe('doc(table(table_row(table_cell("a"), table_cell("b"))), paragraph("after"))');
  view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 3)));
  expect(table.exit(view.state, view.dispatch)).toBe(true);
  expect(view.state.selection.$head.parent.textContent).toBe("after");
});

test("a sticky header re-added before a frame still sticks", () => {
  // a sticky header taken away and given back before a frame is drawn still follows scrolling
  vi.useFakeTimers({ toFake: ["requestAnimationFrame", "cancelAnimationFrame"] });
  const place = document.body.appendChild(document.createElement("div"));
  view = new EditorView(place, {
    state: stateOf(union(basicSetup(), table()), ({ doc, table, td, th, tr }) => doc(table(tr(th("a")), tr(td("b"))))),
  });
  const v = view;
  // The page scrolled 50px past the table's top: its header row is kept in view, moved down by as much.
  const rects = vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
    return DOMRect.fromRect(this.tagName === "TABLE" ? { y: -50, height: 200 } : { y: 0, height: 20 });
  });
  const tableElement = () => v.dom.querySelector("table")!;
  const frame = () => vi.advanceTimersToNextFrame();
  frame();
  expect(tableElement().getAttribute("style")).toContain("--editor-table-header-offset: 50px");
  // Off and on again in one task, with a measure already asked for.
  window.dispatchEvent(new Event("scroll"));
  table.toggleHeaderAt(0, "row")(v.state, v.dispatch);
  expect(tableElement().hasAttribute("data-stuck")).toBe(false);
  table.toggleHeaderAt(0, "row")(v.state, v.dispatch);
  frame();
  expect(tableElement().hasAttribute("data-stuck")).toBe(true);
  rects.mockRestore();
  place.remove();
});

test("in an iframe the table keeps one <col> per column", () => {
  const frame = document.body.appendChild(document.createElement("iframe"));
  const doc = frame.contentDocument!;
  const framed = new EditorView(doc.body.appendChild(doc.createElement("div")), {
    state: createState(union(basicSetup(), table()), { content: grid([["a", "b"]]) }),
  });
  const cols = () => framed.dom.querySelectorAll("colgroup > col").length;
  expect(cols()).toBe(2);
  framed.dispatch(framed.state.tr.insertText("x", 3));
  framed.dispatch(framed.state.tr.insertText("y", 3));
  expect(cols()).toBe(2);
  framed.destroy();
  frame.remove();
});

test("a pasted cell's blocks become lines of text", () => {
  // a pasted cell's blocks become lines of its text, and the white space between them goes
  const cell = "<td>\n  <p>one <b>two</b></p>\n  <div><p>three</p></div>\n</td><td>plain <i>text</i></td>";
  const state = createState(union(basicSetup(), table()), { content: `<table><tr>${cell}</tr></table>` });
  expect(state.doc.firstChild?.toString()).toBe('table(table_row(table_cell("one ", strong("two"), hard_break, "three"), table_cell("plain ", em("text"))))');
});

test("blocks pasted into a cell become lines", () => {
  // blocks pasted into a cell join its text a line each, rather than splitting the table; a table pasted in still fills cells
  const { view } = page("<table><tr><td>a</td><td>b</td></tr></table>");
  const paste = (html: string) => pasteHTML(view, html);
  view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 4)));
  paste("<h2>Head</h2><p>one <strong>two</strong></p><pre><code>x\ny</code></pre><ul><li><p>item</p></li></ul>");
  expect(view.state.doc.childCount).toBe(1);
  expect(view.state.doc.toString()).toBe(
    'doc(table(table_row(table_cell("aHead", hard_break, "one ", strong("two"), hard_break, "x", hard_break, "y", hard_break, "item"), table_cell("b"))))',
  );
  paste("<table><tr><td>1</td><td>2</td></tr></table>");
  expect(view.state.doc.childCount).toBe(1);
  expect(view.state.doc.firstChild!.textContent).toContain("2");
});

test("random pastes into cells keep the table and words", () => {
  // random blocks pasted into random cells: the table stays one and whole, every word is kept, and one undo puts it back
  let seed = 9;
  const random = (n: number) => {
    seed = (seed * 1103515245 + 12345) % 2 ** 31;
    return Math.floor((seed / 2 ** 31) * n);
  };
  const { view, press } = page("<table><tr><th>a</th><th>b</th></tr><tr><td>c</td><td>d</td></tr></table><p>e</p>");
  const start = view.state;
  let word = 0;
  const block = () => {
    const w = () => `w${word++}`;
    return [
      () => `<p>${w()} <em>${w()}</em></p>`,
      () => `<h2>${w()}</h2>`,
      () => `<ul><li><p>${w()}</p><ul><li><p>${w()}</p></li></ul></li></ul>`,
      () => `<pre><code>${w()}\n${w()}</code></pre>`,
      () => `<blockquote><p>${w()}</p></blockquote>`,
    ][random(5)]!();
  };
  for (let round = 0; round < 200; round++) {
    view.updateState(start);
    const cells: number[] = [];
    view.state.doc.firstChild!.descendants((node, pos) => {
      if (node.type.spec.tableRole?.includes("cell")) cells.push(pos + 2 + random(node.content.size + 1));
      return true;
    });
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, cells[random(cells.length)]!)));
    const html = Array.from({ length: 1 + random(4) }, block).join("");
    pasteHTML(view, html);
    const where = `round ${round}: ${html}`;
    const { doc } = view.state;
    expect(doc.childCount, where).toBe(2);
    expect(TableMap.get(doc.firstChild!).problems, where).toBeNull();
    for (const each of html.match(/w\d+/g) ?? []) expect(doc.textContent, where).toContain(each);
    press("Mod-z");
    expect(view.state.doc.eq(start.doc), where).toBe(true);
  }
});
