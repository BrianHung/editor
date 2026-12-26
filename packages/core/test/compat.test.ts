import { stateOf } from "@editor-components/test-utils";
import { dropCursor } from "prosemirror-dropcursor";
import { gapCursor } from "prosemirror-gapcursor";
import { history, undo } from "prosemirror-history";
import { keymap as keymapPlugin } from "prosemirror-keymap";
import { Schema } from "prosemirror-model";
import { marks, nodes } from "prosemirror-schema-basic";
import { NodeSelection, TextSelection, type Transaction } from "prosemirror-state";
import { tableEditing, tableNodes } from "prosemirror-tables";
import { EditorView } from "prosemirror-view";
import { describe, expect, test } from "vitest";
import { Command, createState, StateEffect, isActive, keymap, markSpecs, mode, nodeSpecs, effectListener, plugin, setContent, toggleMark } from "../src";
import { htmlOf, textOf } from "../src/serialize";
import { dispatchTransaction, resolveExtension } from "../src/binding";
import { isAllowedDocChange } from "../src/mode";

describe("ProseMirror from the wild drops in as it is", () => {
  test("stock schemas, tables and plugins work", () => {
    // prosemirror-schema-basic's nodes and marks, prosemirror-tables' nodes, and stock plugins
    const state = stateOf(
      [
        nodeSpecs.of(nodes),
        nodeSpecs.of(tableNodes({ tableGroup: "block", cellContent: "block+", cellAttributes: {} })),
        markSpecs.of(marks),
        plugin.of([history(), dropCursor(), gapCursor(), tableEditing(), keymapPlugin({ "Mod-z": undo })]),
      ],
      ({ doc, em, p, table, td, tr }) => doc(p("a ", em("b")), table(tr(td(p("c"))))),
    );
    expect(state.schema.topNodeType.name).toBe("doc");
    expect(Object.keys(state.schema.nodes)).toEqual(expect.arrayContaining(["paragraph", "image", "table", "table_cell"]));
    expect(state.doc.toString()).toBe('doc(paragraph("a ", em("b")), table(table_row(table_cell(paragraph("c")))))');
  });

  test("another editor's schema, whole", () => {
    const theirs = new Schema({ nodes, marks });
    const { schema } = resolveExtension([nodeSpecs.of(theirs.spec.nodes.toObject()), markSpecs.of(theirs.spec.marks.toObject())]);
    expect(Object.keys(schema.nodes)).toEqual(Object.keys(theirs.nodes));
    expect(Object.keys(schema.marks)).toEqual(Object.keys(theirs.marks));
  });
});

test("createState uses a given schema and its document", () => {
  // A CRDT binding's schema and document: its sync compares node types by identity.
  const schema = new Schema({ nodes, marks });
  const doc = schema.node("doc", null, [schema.node("paragraph", null, [schema.text("synced")])]);
  const state = createState([nodeSpecs.of(nodes), markSpecs.of(marks)], { schema, content: doc });
  expect(state.schema).toBe(schema);
  expect(state.doc).toBe(doc);
  expect(state.doc.firstChild!.type).toBe(schema.nodes.paragraph);
});

describe("adding an extension to a running editor", () => {
  const base = () => [nodeSpecs.of(nodes), markSpecs.of(marks), plugin.of(history()), keymap.of({ "Mod-z": undo })];
  const press = (view: EditorView) => view.someProp("handleKeyDown", (f) => f(view, new KeyboardEvent("keydown", { key: "F2" })));

  test("is state.reconfigure; history and selection survive", () => {
    // is state.reconfigure with the union's plugins; the undo history and selection survive
    const extension = base();
    const view = new EditorView(document.createElement("div"), { state: stateOf(extension, ({ doc, p }) => doc(p("hello"))) });
    view.dispatch(view.state.tr.insertText("!", 6));
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 2, 4)));
    const seen: string[] = [];
    const more = [extension, keymap.of({ F2: () => (seen.push("F2"), true) })];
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
      state: stateOf([nodeSpecs.of(nodes), markSpecs.of(marks), plugin.of(history())], ({ doc, p }) => doc(p("hello world"))),
    });
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 1, 6)));
    return view;
  };

  test("sequence runs commands as one undo step, all or none", () => {
    const view = make();
    expect(Command.sequence(toggleMark("strong"), toggleMark("em"))(view.state, view.dispatch)).toBe(true);
    expect(isActive(view.state, "strong") && isActive(view.state, "em")).toBe(true);
    expect(isActive(view.state, view.state.schema.marks.strong!)).toBe(true);
    undo(view.state, view.dispatch);
    expect(htmlOf(view.state.doc)).toBe("<p>hello world</p>");
    expect(Command.sequence(toggleMark("strong"), () => false, toggleMark("em"))(view.state, view.dispatch)).toBe(false);
    expect(htmlOf(view.state.doc)).toBe("<p>hello world</p>");
    view.destroy();
  });

  test("sequence makes every step in a mode that judges edits", () => {
    // in a mode that rewrites or refuses edits, sequence still makes every step, for the mode to judge the transaction it dispatches
    const state = stateOf([nodeSpecs.of(nodes), markSpecs.of(marks), mode({ mode: "suggest" })], ({ doc, p }) => doc(p("ab")));
    const type =
      (text: string): Command =>
      (state, dispatch) => (dispatch?.(state.tr.insertText(text, 2)), true);
    let made: Transaction | undefined;
    expect(Command.sequence(type("x"), type("y"))(state, (tr) => (made = tr))).toBe(true);
    expect(made?.doc.textContent).toBe("ayxb");
    expect(made && isAllowedDocChange(made)).toBe(false);
  });

  test("sequence gives each command the state before it", () => {
    // run or asked, each command is given the state the ones before it left; asked, none dispatches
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
    // A dry run runs the first on a state of its own and asks the second of what it left, dispatching neither.
    const before = view.state;
    expect(Command.sequence(insertX, appendY)(view.state)).toBe(true);
    expect(ran).toEqual(["insertX"]);
    expect(seen).toEqual(["xhello world"]);
    expect(view.state).toBe(before);
    ran.length = 0;
    seen.length = 0;
    // Run, the second sees the first's text in a state of its own, and both go out as one transaction.
    let dispatched = 0;
    expect(
      Command.sequence(insertX, appendY)(view.state, (tr) => {
        dispatched++;
        view.dispatch(tr);
      }),
    ).toBe(true);
    expect(seen).toEqual(["xhello world"]);
    expect(dispatched).toBe(1);
    expect(htmlOf(view.state.doc)).toBe("<p>xhello worldy</p>");
    view.destroy();
  });

  test("sequence carries selection, stored marks and effects", () => {
    const view = make();
    const ping = StateEffect.define<string>({ name: "ping" });
    const pinged: string[][] = [];
    const listened = new EditorView(document.createElement("div"), {
      state: stateOf([nodeSpecs.of(nodes), markSpecs.of(marks), effectListener(ping, (value) => pinged.at(-1)?.push(value))], ({ doc, p }) =>
        doc(p("hello world")),
      ),
      dispatchTransaction,
    });
    const at =
      (pos: number, value: string): Command =>
      (state, dispatch) => {
        dispatch?.(StateEffect.add(state.tr.setSelection(TextSelection.create(state.doc, pos)), ping.of(value)));
        return true;
      };
    pinged.push([]);
    Command.sequence(at(3, "a"), at(5, "b"))(listened.state, listened.dispatch);
    expect(listened.state.selection.from).toBe(5);
    expect(pinged).toEqual([["a", "b"]]);
    listened.destroy();
    view.destroy();
  });

  test("isActive knows marks, textblocks and wrappers", () => {
    // isActive takes a view or a state, and knows marks, textblocks with attrs, and wrappers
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
    expect(textOf(view.state.doc)).toBe("a\n\n");
    undo(view.state, view.dispatch);
    expect(htmlOf(view.state.doc)).toBe("<p>hello world</p>");
    view.destroy();
  });

  test("setContent parses only when it dispatches", () => {
    // setContent parses only when it dispatches: asked whether it applies, it reads nothing
    const view = make();
    const bad = setContent({ type: "doc", content: [{ type: "no_such_node" }] });
    expect(bad(view.state)).toBe(true);
    expect(() => bad(view.state, view.dispatch)).toThrow();
    view.destroy();
  });
});
