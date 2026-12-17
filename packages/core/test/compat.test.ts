import { dropCursor } from "prosemirror-dropcursor";
import { gapCursor } from "prosemirror-gapcursor";
import { history, undo } from "prosemirror-history";
import { keymap as keymapPlugin } from "prosemirror-keymap";
import { Schema } from "prosemirror-model";
import { marks, nodes } from "prosemirror-schema-basic";
import { type Command, NodeSelection, TextSelection, type Transaction } from "prosemirror-state";
import { tableEditing, tableNodes } from "prosemirror-tables";
import { EditorView } from "prosemirror-view";
import { describe, expect, test } from "vitest";
import {
  addEffects,
  createState,
  defineKeymap,
  defineMarks,
  defineMode,
  defineNodes,
  definePlugin,
  dispatchTransaction,
  getHTML,
  getText,
  isActive,
  onEffect,
  resolveExtension,
  sequence,
  setContent,
  StateEffect,
  toggleMark,
  union,
} from "../src";
import { isAllowedDocChange } from "../src/internal";

describe("ProseMirror from the wild drops in as it is", () => {
  test("prosemirror-schema-basic's nodes and marks, prosemirror-tables' nodes, and stock plugins", () => {
    const state = createState(
      union(
        defineNodes(nodes),
        defineNodes(tableNodes({ tableGroup: "block", cellContent: "block+", cellAttributes: {} })),
        defineMarks(marks),
        definePlugin([history(), dropCursor(), gapCursor(), tableEditing(), keymapPlugin({ "Mod-z": undo })]),
      ),
      { content: "<p>a <em>b</em></p><table><tr><td><p>c</p></td></tr></table>" },
    );
    expect(state.schema.topNodeType.name).toBe("doc");
    expect(Object.keys(state.schema.nodes)).toEqual(expect.arrayContaining(["paragraph", "image", "table", "table_cell"]));
    expect(state.doc.toString()).toBe('doc(paragraph("a ", em("b")), table(table_row(table_cell(paragraph("c")))))');
  });

  test("another editor's schema, whole", () => {
    const theirs = new Schema({ nodes, marks });
    const { schema } = resolveExtension(union(defineNodes(theirs.spec.nodes), defineMarks(theirs.spec.marks)));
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
    view.updateState(view.state.reconfigure({ plugins: resolveExtension(more, { schema: view.state.schema }).plugins }));
    expect(press(view)).toBe(true);
    view.updateState(view.state.reconfigure({ plugins: resolveExtension(extension, { schema: view.state.schema }).plugins }));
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
    expect(isActive(view.state, "strong") && isActive(view.state, "em")).toBe(true);
    expect(isActive(view.state, view.state.schema.marks.strong!)).toBe(true);
    undo(view.state, view.dispatch);
    expect(getHTML(view.state.doc)).toBe("<p>hello world</p>");
    expect(sequence(toggleMark("strong"), () => false, toggleMark("em"))(view.state, view.dispatch)).toBe(false);
    expect(getHTML(view.state.doc)).toBe("<p>hello world</p>");
    view.destroy();
  });

  test("in a mode that rewrites or refuses edits, sequence still makes every step, for the mode to judge the transaction it dispatches", () => {
    const state = createState(union(defineNodes(nodes), defineMarks(marks), defineMode({ mode: "suggest" })), { content: "<p>ab</p>" });
    const type =
      (text: string): Command =>
      (state, dispatch) => (dispatch?.(state.tr.insertText(text, 2)), true);
    let made: Transaction | undefined;
    expect(sequence(type("x"), type("y"))(state, (tr) => (made = tr))).toBe(true);
    expect(made?.doc.textContent).toBe("ayxb");
    expect(made && isAllowedDocChange(made)).toBe(false);
  });

  test("run, each command is given the real state the ones before it left; asked without dispatch, none runs", () => {
    const view = make();
    const ran: string[] = [];
    const insertX: Command = (state, dispatch) => {
      if (dispatch) {
        ran.push("insertX");
        dispatch(state.tr.insertText("x", 1));
      }
      return true;
    };
    const seen: string[] = [];
    const appendY: Command = (state, dispatch) => {
      seen.push(state.doc.textContent);
      if (dispatch) dispatch(state.tr.insertText("y", state.doc.content.size - 1));
      return true;
    };
    // A dry run asks each of the state as it is, and runs neither.
    expect(sequence(insertX, appendY)(view.state)).toBe(true);
    expect(ran).toEqual([]);
    expect(seen).toEqual(["hello world"]);
    // Run, the second sees the first's text in a state of its own, and both go out as one transaction.
    let dispatched = 0;
    expect(
      sequence(insertX, appendY)(view.state, (tr) => {
        dispatched++;
        view.dispatch(tr);
      }),
    ).toBe(true);
    expect(seen).toEqual(["hello world", "xhello world"]);
    expect(dispatched).toBe(1);
    expect(getHTML(view.state.doc)).toBe("<p>xhello worldy</p>");
    view.destroy();
  });

  test("a sequence carries each command's selection, stored marks and effects", () => {
    const view = make();
    const ping = StateEffect.define<string>();
    const pinged: string[][] = [];
    const listened = new EditorView(document.createElement("div"), {
      state: createState(
        union(
          defineNodes(nodes),
          defineMarks(marks),
          onEffect(ping, (value) => pinged.at(-1)?.push(value)),
        ),
        {
          content: "<p>hello world</p>",
        },
      ),
      dispatchTransaction,
    });
    const at =
      (pos: number, value: string): Command =>
      (state, dispatch) => {
        dispatch?.(addEffects(state.tr.setSelection(TextSelection.create(state.doc, pos)), ping.of(value)));
        return true;
      };
    pinged.push([]);
    sequence(at(3, "a"), at(5, "b"))(listened.state, listened.dispatch);
    expect(listened.state.selection.from).toBe(5);
    expect(pinged).toEqual([["a", "b"]]);
    listened.destroy();
    view.destroy();
  });

  test("isActive takes a view or a state, and knows marks, textblocks with attrs, and wrappers", () => {
    const view = make();
    setContent("<blockquote><h2>t</h2></blockquote>")(view.state, view.dispatch);
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 3)));
    expect(isActive(view.state, "heading", { level: 2 })).toBe(true);
    expect(isActive(view.state, "heading", { level: 1 })).toBe(false);
    expect(isActive(view.state, "blockquote")).toBe(true);
    expect(isActive(view.state, view.state.schema.nodes.heading!, { level: 2 })).toBe(true);
    expect(isActive(view.state, "nope")).toBe(false);
    setContent("<p>a</p><hr><p>b</p>")(view.state, view.dispatch);
    view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc, 3)));
    expect(isActive(view.state, "horizontal_rule")).toBe(true);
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

  test("setContent parses only when it dispatches: asked whether it applies, it reads nothing", () => {
    const view = make();
    const bad = setContent({ type: "doc", content: [{ type: "no_such_node" }] });
    expect(bad(view.state)).toBe(true);
    expect(() => bad(view.state, view.dispatch)).toThrow();
    view.destroy();
  });
});
