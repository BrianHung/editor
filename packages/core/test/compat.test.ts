import { dropCursor } from "prosemirror-dropcursor";
import { gapCursor } from "prosemirror-gapcursor";
import { history, undo } from "prosemirror-history";
import { keymap } from "prosemirror-keymap";
import { Schema } from "prosemirror-model";
import { marks, nodes } from "prosemirror-schema-basic";
import { type Command, NodeSelection, TextSelection } from "prosemirror-state";
import { tableEditing, tableNodes } from "prosemirror-tables";
import { EditorView } from "prosemirror-view";
import { describe, expect, test } from "vitest";
import {
  createState,
  defineKeymap,
  defineMarks,
  defineNodes,
  definePlugin,
  getHTML,
  getText,
  isActive,
  resolve,
  sequence,
  setContent,
  toggleMark,
  union,
} from "../src";

describe("ProseMirror from the wild drops in as it is", () => {
  test("prosemirror-schema-basic's nodes and marks, prosemirror-tables' nodes, and stock plugins", () => {
    const state = createState(
      union(
        defineNodes(nodes),
        defineNodes(tableNodes({ tableGroup: "block", cellContent: "block+", cellAttributes: {} })),
        defineMarks(marks),
        definePlugin([history(), dropCursor(), gapCursor(), tableEditing(), keymap({ "Mod-z": undo })]),
      ),
      { content: "<p>a <em>b</em></p><table><tr><td><p>c</p></td></tr></table>" },
    );
    expect(state.schema.topNodeType.name).toBe("doc");
    expect(Object.keys(state.schema.nodes)).toEqual(expect.arrayContaining(["paragraph", "image", "table", "table_cell"]));
    expect(state.doc.toString()).toBe('doc(paragraph("a ", em("b")), table(table_row(table_cell(paragraph("c")))))');
  });

  test("another editor's schema, whole", () => {
    const theirs = new Schema({ nodes, marks });
    const { schema } = resolve(union(defineNodes(theirs.spec.nodes), defineMarks(theirs.spec.marks)));
    expect(Object.keys(schema.nodes)).toEqual(Object.keys(theirs.nodes));
    expect(Object.keys(schema.marks)).toEqual(Object.keys(theirs.marks));
  });
});

test("a schema given to createState is the state's, with its document used as it is", () => {
  // A CRDT binding's schema and document: its sync compares node types by identity.
  const schema = new Schema({ nodes, marks });
  const doc = schema.node("doc", null, [schema.node("paragraph", null, [schema.text("synced")])]);
  const state = createState(union(defineNodes(nodes), defineMarks(marks)), { schema, content: doc });
  expect(state.schema).toBe(schema);
  expect(state.doc).toBe(doc);
  expect(state.doc.firstChild!.type).toBe(schema.nodes.paragraph);
});

describe("adding an extension to a running editor", () => {
  const base = () => union(defineNodes(nodes), defineMarks(marks), definePlugin(history()), defineKeymap({ "Mod-z": undo }));
  const press = (view: EditorView) => view.someProp("handleKeyDown", (f) => f(view, new KeyboardEvent("keydown", { key: "F2" })));

  test("is state.reconfigure with the union's plugins; the undo history and selection survive", () => {
    const extension = base();
    const view = new EditorView(document.createElement("div"), { state: createState(extension, { content: "<p>hello</p>" }) });
    view.dispatch(view.state.tr.insertText("!", 6));
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 2, 4)));
    const seen: string[] = [];
    const more = union(extension, defineKeymap({ F2: () => (seen.push("F2"), true) }));
    view.updateState(view.state.reconfigure({ plugins: resolve(more, view.state.schema).plugins }));
    expect(press(view)).toBe(true);
    view.updateState(view.state.reconfigure({ plugins: resolve(extension, view.state.schema).plugins }));
    expect(press(view)).toBeFalsy();
    expect(seen).toEqual(["F2"]);
    expect([view.state.selection.from, view.state.selection.to]).toEqual([2, 4]);
    expect(undo(view.state, view.dispatch)).toBe(true);
    expect(view.state.doc.textContent).toBe("hello");
    view.destroy();
  });
});

describe("helpers: sequence, isActive, content in and out", () => {
  const make = () => {
    const view = new EditorView(document.createElement("div"), {
      state: createState(union(defineNodes(nodes), defineMarks(marks), definePlugin(history())), { content: "<p>hello world</p>" }),
    });
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 1, 6)));
    return view;
  };

  test("sequence runs commands in order as one undo step; if one doesn't apply, none do", () => {
    const view = make();
    expect(sequence(toggleMark("strong"), toggleMark("em"))(view.state, view.dispatch)).toBe(true);
    expect(isActive(view, "strong") && isActive(view, "em")).toBe(true);
    undo(view.state, view.dispatch);
    expect(getHTML(view.state.doc)).toBe("<p>hello world</p>");
    expect(sequence(toggleMark("strong"), () => false, toggleMark("em"))(view.state, view.dispatch)).toBe(false);
    expect(getHTML(view.state.doc)).toBe("<p>hello world</p>");
    view.destroy();
  });

  test("asked without dispatch, sequence asks each command of the state the earlier ones leave", () => {
    const view = make();
    const insertX: Command = (state, dispatch) => (dispatch?.(state.tr.insertText("x", 1)), true);
    const needsX: Command = (state) => state.doc.textContent.startsWith("x");
    expect(needsX(view.state)).toBe(false);
    expect(sequence(insertX, needsX)(view.state)).toBe(true);
    expect(getHTML(view.state.doc)).toBe("<p>hello world</p>");
    view.destroy();
  });

  test("isActive takes a view or a state, and knows marks, textblocks with attrs, and wrappers", () => {
    const view = make();
    setContent("<blockquote><h2>t</h2></blockquote>")(view.state, view.dispatch);
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 3)));
    expect(isActive(view, "heading", { level: 2 })).toBe(true);
    expect(isActive(view.state, "heading", { level: 1 })).toBe(false);
    expect(isActive(view, "blockquote")).toBe(true);
    expect(isActive(view, "nope")).toBe(false);
    setContent("<p>a</p><hr><p>b</p>")(view.state, view.dispatch);
    view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc, 3)));
    expect(isActive(view, "horizontal_rule")).toBe(true);
    view.destroy();
  });

  test("setContent is undoable; HTML and text come out", () => {
    const view = make();
    setContent({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "a" }] }, { type: "paragraph" }] })(view.state, view.dispatch);
    expect(getText(view.state.doc)).toBe("a\n\n");
    undo(view.state, view.dispatch);
    expect(getHTML(view.state.doc)).toBe("<p>hello world</p>");
    view.destroy();
  });
});
