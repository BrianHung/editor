import { Command, mode, union } from "@editor-components/core";
import { dispatchTransaction } from "@editor-components/core/binding";
import { TextSelection } from "prosemirror-state";
import { basicSetup } from "@editor-components/basic";
import { collabPeers, stateOf } from "@editor-components/test-utils";
import { redo, undo } from "@editor-components/core";
import { EditorView } from "prosemirror-view";
import { afterEach, expect, test, vi } from "vitest";
import { type CommentRange, commentsOf, comments } from "../src";

let view: EditorView;
afterEach(() => view?.destroy());

// "<p>hello world</p>": h is at 1, the space at 6, w at 7.
function setup(onChange?: (comments: readonly CommentRange[]) => void) {
  const extension = union(basicSetup(), comments({ onChange }));
  view = new EditorView(document.createElement("div"), { state: stateOf(extension, ({ doc, p }) => doc(p("hello world"))), dispatchTransaction });
  return (command: ReturnType<typeof comments.add>) => command(view.state, view.dispatch);
}

const ranges = (state = view.state) => commentsOf(state).comments.map(({ id, from, to, orphaned }) => ({ id, from, to, orphaned }));

test("anchors map through edits; deleted text orphans them", () => {
  // anchors map through edits with typing at either edge outside, and deleted text orphans them
  const onChange = vi.fn();
  const run = setup(onChange);
  run(comments.set([{ id: "a", from: 7, to: 12 }]));
  expect(onChange).not.toHaveBeenCalled();

  view.dispatch(view.state.tr.insertText(">> ", 1)); // before: "world" is now 10–15
  view.dispatch(view.state.tr.insertText("_", 10)); // at its start: outside
  view.dispatch(view.state.tr.insertText("!", 16)); // at its end: outside
  view.dispatch(view.state.tr.insertText("-", 13)); // inside: it grows
  expect(ranges()).toEqual([{ id: "a", from: 11, to: 17, orphaned: false }]);
  expect(onChange).toHaveBeenLastCalledWith(commentsOf(view.state).comments);

  view.dispatch(view.state.tr.delete(10, 17));
  expect(ranges()).toEqual([{ id: "a", from: 10, to: 10, orphaned: true }]);
  expect(comments.at(view.state, 10)).toEqual([]);
  expect(view.dom.querySelector("[data-comment]")).toBeNull();
  run(comments.remove("a"));
  expect(onChange).toHaveBeenLastCalledWith([]);
  expect(run(comments.add("empty", { from: 3, to: 3 }))).toBe(false);
  expect(() => run(comments.add("past", { from: 3, to: view.state.doc.content.size + 1 }))).toThrow(RangeError);
});

test("comments.set throws RangeError for an anchor outside", () => {
  // comments.set throws a RangeError for an anchor outside the document, as comments.add does, rather than clamping it
  const run = setup();
  const size = view.state.doc.content.size;
  expect(() => run(comments.set([{ id: "past", from: 3, to: size + 1 }]))).toThrow(RangeError);
  expect(() => comments.set([{ id: "backwards", from: 5, to: 3 }])(view.state)).toThrow(RangeError);
  expect(run(comments.set([{ id: "whole", from: 0, to: size }]))).toBe(true);
  expect(ranges()).toEqual([{ id: "whole", from: 0, to: size, orphaned: false }]);
});

test("undoing a delete restores an orphaned comment", () => {
  // undoing the delete puts an orphaned comment back on its text; redoing orphans it again
  const run = setup();
  run(comments.add("a", { from: 8, to: 10 })); // "or" in "world"
  view.dispatch(view.state.tr.delete(6, 12));
  undo(view.state, view.dispatch);
  expect(ranges()).toEqual([{ id: "a", from: 8, to: 10, orphaned: false }]);
  expect(view.dom.querySelector("[data-comment]")?.textContent).toBe("or");
  redo(view.state, view.dispatch);
  expect(ranges()).toEqual([{ id: "a", from: 6, to: 6, orphaned: true }]);
});

test("overlapping comments split; a click picks the shortest", () => {
  // overlapping comments split into pieces; a click makes the shortest under it active, and a click elsewhere clears it
  const run = setup();
  run(
    comments.set([
      { id: "a", from: 1, to: 9 },
      { id: "b", from: 7, to: 11 },
    ]),
  );
  const pieces = () =>
    [...view.dom.querySelectorAll("[data-comment]")].map((el) => [el.textContent, el.getAttribute("data-comment-ids"), el.hasAttribute("data-active")]);
  run(comments.setActive("b"));
  expect(pieces()).toEqual([
    ["hello ", "a", false],
    ["wo", "a b", true],
    ["rl", "b", true],
  ]);
  const click = (pos: number) => view.someProp("handleClick", (f) => f(view, pos, new MouseEvent("click")));
  click(3);
  expect(commentsOf(view.state).active).toBe("a");
  click(10);
  expect(commentsOf(view.state).active).toBe("b");
  click(12);
  expect(commentsOf(view.state).active).toBeNull();
});

test("with two peers, only the editing peer reports anchors", () => {
  // with two peers, an edit moves the anchors on both, and only the peer that made it reports them
  const reports = { ada: vi.fn(), bob: vi.fn() };
  const { peers, sync } = collabPeers(({ doc, p }) => doc(p("hello world")), {
    ada: union(basicSetup(), comments({ onChange: reports.ada })),
    bob: union(basicSetup(), comments({ onChange: reports.bob })),
  });
  // Each peer drawn, as an app has them: onChange runs as a view updates.
  const views = peers.map((peer) => (peer.view = new EditorView(document.createElement("div"), { state: peer.state })));
  const show = () => {
    for (const [i, peer] of peers.entries()) views[i]!.updateState(peer.state);
  };
  const [ada, bob] = peers as [(typeof peers)[0], (typeof peers)[0]];

  // Both load the app's anchors; neither writes them back.
  for (const peer of peers) comments.set([{ id: "a", from: 7, to: 12 }])(peer.state, (tr) => peer.edit(() => tr));
  show();
  ada.edit((state) => state.tr.insertText("oh ", 1));
  show();
  sync();
  show();

  expect(ranges(ada.state)).toEqual([{ id: "a", from: 10, to: 15, orphaned: false }]);
  expect(ranges(bob.state)).toEqual(ranges(ada.state));
  expect(reports.ada).toHaveBeenCalledTimes(1);
  expect(reports.bob).not.toHaveBeenCalled();
  for (const v of views) v.destroy();
});

test("whole-document replacement keeps every anchor", () => {
  // a binding that replaces the whole document on each remote change (y-prosemirror) keeps every anchor on its text
  const { peers, sync } = collabPeers(
    ({ doc, p }) => doc(p("hello world"), p("second line")),
    { ada: union(basicSetup(), comments()), bob: union(basicSetup(), comments()) },
    { wholeDocument: true },
  );
  const [ada, bob] = peers as [(typeof peers)[0], (typeof peers)[0]];
  for (const peer of peers)
    comments.set([
      { id: "a", from: 7, to: 12 },
      { id: "b", from: 14, to: 20 },
    ])(peer.state, (tr) => peer.edit(() => tr));
  // A keystroke before both, one between them, and one inside the second.
  ada.edit((state) => state.tr.insertText("oh ", 1));
  sync();
  expect(bob.state.doc.textContent).toBe("oh hello worldsecond line");
  expect(ranges(bob.state)).toEqual([
    { id: "a", from: 10, to: 15, orphaned: false },
    { id: "b", from: 17, to: 23, orphaned: false },
  ]);
  // Each keystroke on its own, as the binding sends them.
  ada.edit((state) => state.tr.insertText("!", 15));
  sync();
  ada.edit((state) => state.tr.insertText("-", 20));
  sync();
  expect(ranges(bob.state)).toEqual([
    { id: "a", from: 10, to: 15, orphaned: false },
    { id: "b", from: 18, to: 25, orphaned: false },
  ]);
  expect(ranges(bob.state)).toEqual(ranges(ada.state));
  // Its text gone on the other peer, it is orphaned here too.
  ada.edit((state) => state.tr.delete(10, 15));
  sync();
  expect(ranges(bob.state)[0]).toMatchObject({ id: "a", orphaned: true });
});

test("far-apart edits in one replace keep every anchor", () => {
  // two edits far apart that arrive in one whole-document replace (a batch, a reconnect) keep every anchor between them
  const { peers, sync } = collabPeers(
    ({ doc, p }) => doc(p("first"), p("hello world"), p("second line"), p("last")),
    { ada: union(basicSetup(), comments()), bob: union(basicSetup(), comments()) },
    { wholeDocument: true },
  );
  const [ada, bob] = peers as [(typeof peers)[0], (typeof peers)[0]];
  for (const peer of peers)
    comments.set([
      { id: "a", from: 14, to: 19 },
      { id: "b", from: 21, to: 27 },
    ])(peer.state, (tr) => peer.edit(() => tr));
  // Ada types in the first block and the last while offline; Bob gets both in one replace.
  ada.edit((state) => state.tr.insertText("1", 1));
  ada.edit((state) => state.tr.insertText("2", state.doc.content.size - 1));
  sync();
  expect(bob.state.doc.textContent).toBe("1firsthello worldsecond linelast2");
  expect(ranges(bob.state)).toEqual([
    { id: "a", from: 15, to: 20, orphaned: false },
    { id: "b", from: 22, to: 28, orphaned: false },
  ]);
  expect(ranges(bob.state)).toEqual(ranges(ada.state));
});

test("each local change is reported once, peer changes never", () => {
  // each change made here is reported once, when the view is shown several at once, and another peer's never
  const reports = { ada: vi.fn(), bob: vi.fn() };
  const { peers, sync } = collabPeers(({ doc, p }) => doc(p("hello world")), {
    ada: union(basicSetup(), comments({ onChange: reports.ada })),
    bob: union(basicSetup(), comments({ onChange: reports.bob })),
  });
  const views = peers.map((peer) => (peer.view = new EditorView(document.createElement("div"), { state: peer.state })));
  const show = () => {
    for (const [i, peer] of peers.entries()) views[i]?.updateState(peer.state);
  };
  const [ada] = peers as [(typeof peers)[0]];
  // Three changes before Ada's view is drawn again, as React draws only the newest state.
  comments.add("a", { from: 7, to: 12 })(ada.state, (tr) => ada.edit(() => tr));
  ada.edit((state) => state.tr.insertText("oh ", 1));
  comments.remove("a")(ada.state, (tr) => ada.edit(() => tr));
  show();
  sync();
  show();
  show();
  expect(reports.ada).toHaveBeenCalledTimes(3);
  expect(reports.ada.mock.calls.map(([comments]) => comments.length)).toEqual([1, 1, 0]);
  expect(reports.bob).not.toHaveBeenCalled();
  for (const v of views) v.destroy();
});

test("comment mode adds, replies and resolves without editing", () => {
  // in the comment mode a comment is added, replied to and resolved while the text stays as it is, and another peer's edit moves it
  const { peers, sync } = collabPeers(({ doc, p }) => doc(p("hello world")), {
    ada: union(basicSetup(), mode({ mode: "edit" })),
    bo: union(basicSetup(), comments(), mode({ mode: "comment" })),
  });
  const [ada, bo] = peers as [(typeof peers)[number], (typeof peers)[number]];
  const run = (command: Command) => command(bo.state, (tr) => bo.edit(() => tr));
  // Bo selects "world" and comments on it; a reply is the app's thread, kept under the same id.
  bo.edit((s) => s.tr.setSelection(TextSelection.create(s.doc, 7, 12)));
  expect(run(comments.add("c1"))).toBe(true);
  bo.edit((s) => s.tr.insertText("typed", 7));
  expect(bo.state.doc.textContent).toBe("hello world");
  expect(commentsOf(bo.state).comments.map((c) => bo.state.doc.textBetween(c.from, c.to))).toEqual(["world"]);
  // Ada edits before it; the comment moves with its text.
  ada.edit((s) => s.tr.insertText("oh ", 1));
  sync();
  expect(bo.state.doc.textContent).toBe("oh hello world");
  expect(commentsOf(bo.state).comments.map((c) => bo.state.doc.textBetween(c.from, c.to))).toEqual(["world"]);
  // Resolving takes its anchor away.
  expect(run(comments.remove("c1"))).toBe(true);
  expect(commentsOf(bo.state).comments).toEqual([]);
});

test("two comments added in one sequence are both kept", () => {
  // every effect in a transaction is read, in order: two comments added in one sequence are both kept
  const run = setup();
  run(Command.sequence(comments.add("a", { from: 1, to: 6 }), comments.add("b", { from: 7, to: 12 }), comments.setActive("b")));
  expect(ranges()).toEqual([
    { id: "a", from: 1, to: 6, orphaned: false },
    { id: "b", from: 7, to: 12, orphaned: false },
  ]);
  expect(commentsOf(view.state).active).toBe("b");
  // Added and removed in one: the order decides.
  run(Command.sequence(comments.add("c", { from: 2, to: 4 }), comments.remove("a")));
  expect(ranges().map((c) => c.id)).toEqual(["b", "c"]);
});

test("text typed at a nested comment's start is the outer's", () => {
  // text typed where one overlapping comment starts inside another is drawn as the outer one's
  const run = setup();
  // "hello world": a over "hello wo", b over "o world".
  run(comments.add("a", { from: 1, to: 9 }));
  run(comments.add("b", { from: 5, to: 12 }));
  view.dispatch(view.state.tr.insertText("X", 5));
  view.dispatch(view.state.tr.insertText("Y", 10));
  expect(comments.at(view.state, 5).map((c) => c.id)).toEqual(["a"]);
  const drawn = [...view.dom.querySelectorAll("[data-comment]")].map((el) => [el.textContent, el.getAttribute("data-comment-ids")]);
  expect(drawn).toEqual([
    ["hellX", "a"],
    ["o wo", "a b"],
    ["Yrld", "b"],
  ]);
});

test("onActiveChange hears why a comment became active, and cancel keeps the one before", () => {
  const heard: string[] = [];
  const extension = union(
    basicSetup(),
    comments({
      onActiveChange: (id, details) => {
        heard.push(`${id} ${details.reason}`);
        if (id === null) details.cancel();
      },
    }),
  );
  view = new EditorView(document.createElement("div"), { state: stateOf(extension, ({ doc, p }) => doc(p("hello world"))), dispatchTransaction });
  comments.set([{ id: "a", from: 7, to: 12 }])(view.state, view.dispatch);
  view.someProp("handleClick", (f) => f(view, 8, new MouseEvent("click")));
  comments.setActive(null)(view.state, view.dispatch);
  expect(commentsOf(view.state).active).toBe("a");
  expect(heard).toEqual(["a pointer", "null imperative"]);
});
