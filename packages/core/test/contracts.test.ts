import { closeHistory, history, undoDepth } from "prosemirror-history";
import { NodeSelection, TextSelection } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import { afterEach, expect, test, vi } from "vitest";
import { Command, createState, insertNode, keymap, nodeSpecs, plugins, Prec, setContent, transactionListener, union } from "../src";
import { dispatchTransaction } from "../src/binding";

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
  const state = createState(nodes, { content: "<p>abc</p>" });
  // The cursor in the text: ab|c.
  let next = state.apply(state.tr.setSelection(TextSelection.create(state.doc, 3)));
  insertNode("horizontal_rule")(next, (tr) => {
    next = next.apply(tr);
  });
  expect(next.doc.toString()).toBe('doc(paragraph("ab"), horizontal_rule, paragraph("c"))');
  expect(next.selection).toBeInstanceOf(NodeSelection);
});

test("setContent replaces the document and its attributes", () => {
  let state = createState(nodes, { content: "<p>a</p>" });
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
  const state = createState(union(nodes, keymap.of({ "Ctrl-b": lower }), Prec.high(keymap.of({ "Mod-b": null }))), {
    content: "<p>a</p>",
  });
  view = new EditorView(document.createElement("div"), { state, dispatchTransaction });
  const event = new KeyboardEvent("keydown", { key: "b", ctrlKey: true, bubbles: true, cancelable: true });
  view.someProp("handleKeyDown", (f) => f(view as EditorView, event));
  expect(lower).not.toHaveBeenCalled();
});

test("an unrecorded state is heard as a gap, never silence", () => {
  // listeners hear a state given to the view that isn't recorded (a fresh one), as a gap, never silence
  const heard = vi.fn();
  const ext = union(nodes, transactionListener.of(heard));
  view = new EditorView(document.createElement("div"), { state: createState(ext, { content: "<p>a</p>" }), dispatchTransaction });
  view.updateState(createState(ext, { content: "<p>replaced</p>" }));
  expect(heard).toHaveBeenCalledTimes(1);
  expect(heard.mock.calls[0]?.[0].gap).toBe(true);
});

test("sequence keeps a command's closeHistory", () => {
  const ext = union(nodes, plugins.of(history()));
  let state = createState(ext, { content: "<p>a</p>" });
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
  const ext = union(nodes, plugins.of(history()));
  const outOfHistory: Command = (s, d) => (d?.(s.tr.setSelection(TextSelection.create(s.doc, 1)).setMeta("addToHistory", false)), true);
  const type: Command = (s, d) => (d?.(s.tr.insertText("x", 1)), true);
  const typeOutOfHistory: Command = (s, d) => (d?.(s.tr.insertText("x", 1).setMeta("addToHistory", false)), true);
  const depthAfter = (command: Command) => {
    let state = createState(ext, { content: "<p>a</p>" });
    command(state, (tr) => (state = state.apply(tr)));
    return undoDepth(state);
  };
  expect(depthAfter(Command.sequence(outOfHistory, type))).toBe(1);
  expect(depthAfter(Command.sequence(type, outOfHistory))).toBe(1);
  expect(depthAfter(Command.sequence(outOfHistory, typeOutOfHistory))).toBe(0);
});
