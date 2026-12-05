import { dropCursor } from "prosemirror-dropcursor";
import { gapCursor } from "prosemirror-gapcursor";
import { history, undo } from "prosemirror-history";
import { keymap } from "prosemirror-keymap";
import { marks, nodes } from "prosemirror-schema-basic";
import { Schema } from "prosemirror-model";
import { TextSelection } from "prosemirror-state";
import { tableEditing, tableNodes } from "prosemirror-tables";
import { describe, expect, test } from "vitest";
import { createEditor, defineKeymap, defineMarks, defineNodeSpec, defineNodes, definePlugin, union } from "../src";

describe("ProseMirror from the wild drops in as it is", () => {
  test("prosemirror-schema-basic's nodes and marks, prosemirror-tables' nodes, and stock plugins", () => {
    const editor = createEditor({
      extension: union(
        defineNodes(nodes),
        defineNodes(tableNodes({ tableGroup: "block", cellContent: "block+", cellAttributes: {} })),
        defineMarks(marks),
        definePlugin([history(), dropCursor(), gapCursor(), tableEditing(), keymap({ "Mod-z": undo })]),
      ),
      defaultContent: "<p>a <em>b</em></p><table><tr><td><p>c</p></td></tr></table>",
    });
    expect(editor.schema.topNodeType.name).toBe("doc");
    expect(Object.keys(editor.schema.nodes)).toEqual(expect.arrayContaining(["paragraph", "image", "table", "table_cell"]));
    expect(editor.state.doc.toString()).toBe('doc(paragraph("a ", em("b")), table(table_row(table_cell(paragraph("c")))))');
  });

  test("another editor's schema, whole", () => {
    const theirs = new Schema({ nodes, marks });
    const editor = createEditor({ extension: union(defineNodes(theirs.spec.nodes), defineMarks(theirs.spec.marks)) });
    expect(Object.keys(editor.schema.nodes)).toEqual(Object.keys(theirs.nodes));
    expect(Object.keys(editor.schema.marks)).toEqual(Object.keys(theirs.marks));
  });

  test("its state and view are plain ProseMirror: hand the plugins to a view you make", () => {
    const editor = createEditor({ extension: union(defineNodes(nodes), defineMarks(marks)) });
    const state = editor.createState({ content: "<p>x</p>" });
    expect(state.plugins).toEqual(editor.plugins);
    expect(state.schema).toBe(editor.schema);
  });
});

describe("use", () => {
  const base = () => union(defineNodes(nodes), defineMarks(marks), definePlugin(history()), defineKeymap({ "Mod-z": undo }));

  test("adds keys and commands while it runs, and takes them out again", () => {
    const editor = createEditor({ extension: base() });
    const view = editor.mount(document.createElement("div"));
    const seen: string[] = [];
    const press = () => view.someProp("handleKeyDown", (f) => f(view, new KeyboardEvent("keydown", { key: "F2" })));
    expect(press()).toBeFalsy();
    const stop = editor.use(defineKeymap({ F2: () => (seen.push("F2"), true) }));
    expect(press()).toBe(true);
    stop();
    stop(); // twice is harmless
    expect(press()).toBeFalsy();
    expect(seen).toEqual(["F2"]);
    editor.unmount();
  });

  test("keeps every plugin's state: the undo history survives a menu mounting", () => {
    const editor = createEditor({ extension: base() });
    const view = editor.mount(document.createElement("div"));
    view.dispatch(view.state.tr.insertText("hello", 1));
    const stop = editor.use(defineKeymap({ F2: () => true }));
    stop();
    expect(editor.exec(undo)).toBe(true);
    expect(view.state.doc.textContent).toBe("");
    editor.unmount();
  });

  test("tells subscribers, so a framework holding the state can reconfigure it", () => {
    const editor = createEditor({ extension: base() });
    let told = 0;
    const off = editor.subscribe(() => told++);
    const stop = editor.use(defineKeymap({ F2: () => true }));
    stop();
    off();
    editor.use(defineKeymap({ F3: () => true }));
    expect(told).toBe(2);
  });

  test("refuses nodes and marks, which are fixed when the editor is made", () => {
    const editor = createEditor({ extension: base() });
    expect(() => editor.use(defineNodeSpec({ name: "late", group: "block" }))).toThrow(/fixed when the editor is made/);
  });

  test("a selection survives too", () => {
    const editor = createEditor({ extension: base(), defaultContent: "<p>hello</p>" });
    const view = editor.mount(document.createElement("div"));
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 2, 4)));
    editor.use(definePlugin([]));
    expect([view.state.selection.from, view.state.selection.to]).toEqual([2, 4]);
    editor.unmount();
  });
});
