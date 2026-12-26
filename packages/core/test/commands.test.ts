import { stateOf, tagged } from "@editor-components/test-utils";
import { closeHistory, history, undoDepth } from "prosemirror-history";
import { NodeSelection, TextSelection, Plugin } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import { afterEach, expect, test, vi, describe } from "vitest";
import {
  Command,
  insertNode,
  keymap,
  nodeSpecs,
  plugin,
  Prec,
  setContent,
  transactionListener,
  clearFormatting,
  createState,
  markSpecs,
  menuItemState,
  setBlockType,
  toggleBlockType,
} from "../src";
import { dispatchTransaction } from "../src/binding";
import { htmlOf } from "../src/serialize";

const nodes = nodeSpecs.of({
  doc: { content: "block+", attrs: { theme: { default: "light" } } },
  paragraph: { content: "text*", group: "block", toDOM: () => ["p", 0], parseDOM: [{ tag: "p" }] },
  horizontal_rule: { group: "block", atom: true, toDOM: () => ["hr"], parseDOM: [{ tag: "hr" }] },
  text: {},
});

let view: EditorView | undefined;
afterEach(() => view?.destroy());

test("insertNode selects a block atom it inserts", () => {
  // insertNode selects a block atom it inserts (doc: 'selecting it when it is an atom')
  const state = stateOf(nodes, ({ doc, p }) => doc(p("abc")));
  // The cursor in the text: ab|c.
  let next = state.apply(state.tr.setSelection(TextSelection.create(state.doc, 3)));
  insertNode("horizontal_rule")(next, (tr) => {
    next = next.apply(tr);
  });
  expect(next.doc.toString()).toBe('doc(paragraph("ab"), horizontal_rule, paragraph("c"))');
  expect(next.selection).toBeInstanceOf(NodeSelection);
});

test("insertNode applies only where the node can go", () => {
  // a node no block around the selection can hold isn't inserted, and the dry run says so first
  const item = nodeSpecs.of({ item: { content: "text*", toDOM: () => ["li", 0] } });
  const state = stateOf([nodes, item], ({ doc, p }) => doc(p("abc")));
  expect(insertNode("horizontal_rule")(state)).toBe(true);
  expect(insertNode("item")(state)).toBe(false);
  expect(insertNode("item")(state, () => expect.unreachable())).toBe(false);
});

test("setContent replaces the document and its attributes", () => {
  let state = stateOf(nodes, ({ doc, p }) => doc(p("a")));
  const json = { type: "doc", attrs: { theme: "dark" }, content: [{ type: "paragraph", content: [{ type: "text", text: "b" }] }] };
  setContent(json)(state, (tr) => {
    state = state.apply(tr);
  });
  expect(state.doc.textContent).toBe("b");
  expect(state.doc.attrs.theme).toBe("dark");
});

test("Mod- unbinding uses the platform's name for the key", () => {
  // a key a higher keymap unbinds with Mod- is unbound under the name it has on this platform (Ctrl- off a Mac)
  const lower = vi.fn<Command>(() => true);
  const state = stateOf([nodes, keymap.of({ "Ctrl-b": lower }), Prec.high(keymap.of({ "Mod-b": null }))], ({ doc, p }) => doc(p("a")));
  view = new EditorView(document.createElement("div"), { state, dispatchTransaction });
  const event = new KeyboardEvent("keydown", { key: "b", ctrlKey: true, bubbles: true, cancelable: true });
  view.someProp("handleKeyDown", (f) => f(view as EditorView, event));
  expect(lower).not.toHaveBeenCalled();
});

test("an unrecorded state is heard as untracked, never silence", () => {
  // listeners hear a state given to the view that isn't recorded (a fresh one), as a gap, never silence
  const heard = vi.fn();
  const ext = [nodes, transactionListener.of(heard)];
  view = new EditorView(document.createElement("div"), { state: stateOf(ext, ({ doc, p }) => doc(p("a"))), dispatchTransaction });
  view.updateState(stateOf(ext, ({ doc, p }) => doc(p("replaced"))));
  expect(heard).toHaveBeenCalledTimes(1);
  expect(heard.mock.calls[0]?.[0].untracked).toBe(true);
});

test("sequence keeps a command's closeHistory", () => {
  const ext = [nodes, plugin.of(history())];
  let state = stateOf(ext, ({ doc, p }) => doc(p("a")));
  const type =
    (text: string): Command =>
    (s, d) => (d?.(s.tr.insertText(text, s.selection.from)), true);
  const closeAndType =
    (text: string): Command =>
    (s, d) => (d?.(closeHistory(s.tr.insertText(text, s.selection.from))), true);
  const run = (c: Command) => c(state, (tr) => (state = state.apply(tr)));
  run(type("x"));
  // Plain: closeHistory(tr) on its own opens a new undo step.
  let plain = state;
  closeAndType("y")(plain, (tr) => (plain = plain.apply(tr)));
  expect(undoDepth(plain)).toBe(2);
  // The same command through sequence should too.
  run(Command.sequence(closeAndType("y")));
  expect(undoDepth(state)).toBe(2);
});

test("sequence keeps edits in history beside skipped steps", () => {
  // sequence keeps its edits in the history beside a step out of it (a selection, a fold), and leaves them out when every edit is
  const ext = [nodes, plugin.of(history())];
  const outOfHistory: Command = (s, d) => (d?.(s.tr.setSelection(TextSelection.create(s.doc, 1)).setMeta("addToHistory", false)), true);
  const type: Command = (s, d) => (d?.(s.tr.insertText("x", 1)), true);
  const typeOutOfHistory: Command = (s, d) => (d?.(s.tr.insertText("x", 1).setMeta("addToHistory", false)), true);
  const depthAfter = (command: Command) => {
    let state = stateOf(ext, ({ doc, p }) => doc(p("a")));
    command(state, (tr) => (state = state.apply(tr)));
    return undoDepth(state);
  };
  expect(depthAfter(Command.sequence(outOfHistory, type))).toBe(1);
  expect(depthAfter(Command.sequence(type, outOfHistory))).toBe(1);
  expect(depthAfter(Command.sequence(outOfHistory, typeOutOfHistory))).toBe(0);
});

describe("a sequence a filter refuses", () => {
  const nodes = nodeSpecs.of({
    doc: { content: "block+" },
    paragraph: { content: "text*", group: "block", toDOM: () => ["p", 0], parseDOM: [{ tag: "p" }] },
    text: {},
  });

  // A filter that refuses any transaction inserting "x" (a limit, a lock, a read-only range).
  const noX = plugin.of(new Plugin({ filterTransaction: (tr) => !tr.docs.length || !tr.doc.textContent.includes("x") }));
  const insert =
    (text: string): Command =>
    (state, dispatch) => (dispatch?.(state.tr.insertText(text, 1)), true);

  // `sequence` applies only when every command does: a filter refusing one command's transaction
  // refuses the whole sequence, rather than leaving that command's steps out.
  test("sequence applies nothing when a filter refuses", () => {
    let state = stateOf([nodes, noX], ({ doc, p }) => doc(p("ab")));
    const ran = Command.sequence(insert("x"), insert("y"))(state, (tr) => (state = state.apply(tr)));
    expect(ran).toBe(false);
    expect(state.doc.textContent).toBe("ab");
  });
});

describe("clearFormatting", () => {
  const extension = [
    nodeSpecs.of({
      doc: { content: "block+" },
      text: { group: "inline" },
      paragraph: { content: "inline*", group: "block", parseDOM: [{ tag: "p" }], toDOM: () => ["p", 0] },
    }),
    markSpecs.of({
      strong: { parseDOM: [{ tag: "strong" }], toDOM: () => ["strong", 0] },
      em: { parseDOM: [{ tag: "em" }], toDOM: () => ["em", 0] },
      link: {
        attrs: { href: {} },
        inclusive: false,
        parseDOM: [{ tag: "a[href]", getAttrs: (dom) => ({ href: dom.getAttribute("href") }) }],
        toDOM: (m) => ["a", { href: m.attrs.href }, 0],
      },
    }),
  ];

  const { doc, p, strong, em, link } = tagged<"strong" | "em" | "link">(extension);

  test("clearFormatting removes styles and keeps links", () => {
    // clearFormatting takes the styles off the selection and keeps its links; it needs a selection with some
    const start = doc(p("<a>", strong("bold ", em("both")), " ", link({ href: "/x" }, strong("link")), " plain<b>"));
    const view = new EditorView(document.createElement("div"), { state: createState(extension, { content: start }) });
    const { a: from = 0, b: to = 0 } = start.tag;
    const select = (from: number, to: number) => view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, from, to)));
    select(from, from);
    expect(clearFormatting(view.state)).toBe(false);
    select(from, to);
    expect(clearFormatting(view.state, view.dispatch)).toBe(true);
    expect(htmlOf(view.state.doc)).toBe('<p>bold both <a href="/x">link</a> plain</p>');
    // Nothing left to clear.
    expect(clearFormatting(view.state)).toBe(false);
    view.destroy();
  });
});

test("setBlockType answers false for a type that isn't a textblock", () => {
  // a menu asks setBlockType("horizontal_rule") whether it applies: false, not prosemirror-commands' throw
  const state = stateOf(nodes, ({ doc, p }) => doc(p("abc")));
  expect(setBlockType("horizontal_rule")(state)).toBe(false);
  expect(toggleBlockType("horizontal_rule")(state)).toBe(false);
});

test("a menu item that throws when asked is named in development", () => {
  // menuItemState reports the item whose command threw on a dry run, with the cause
  const state = stateOf(nodes, ({ doc, p }) => doc(p("abc")));
  const item = {
    name: "broken",
    label: "Broken",
    run: () => {
      throw new RangeError("no");
    },
  };
  expect(() => menuItemState(state, item)).toThrow(expect.objectContaining({ code: "core/menu-item-threw", cause: expect.any(RangeError) }));
});
