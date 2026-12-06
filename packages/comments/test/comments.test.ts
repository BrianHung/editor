import { createState, union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/extensions";
import { redo, undo } from "prosemirror-history";
import { EditorView } from "prosemirror-view";
import { afterEach, expect, test, vi } from "vitest";
import { addComment, type Comment, commentsAt, commentsOf, defineComments, removeComment, setActiveComment, setComments } from "../src";

let view: EditorView;
afterEach(() => view?.destroy());

// "<p>hello world</p>": h is at 1, the space at 6, w at 7.
function setup(onChange?: (comments: readonly Comment[]) => void) {
  const extension = union(defineBasicExtension(), defineComments({ onChange }));
  view = new EditorView(document.createElement("div"), { state: createState(extension, { content: "<p>hello world</p>" }) });
  const run = (command: ReturnType<typeof addComment>) => command(view.state, view.dispatch);
  return run;
}

const ranges = () => commentsOf(view.state).map(({ id, from, to, orphaned }) => ({ id, from, to, orphaned }));

test("anchors map through edits, and text typed at either edge stays outside", () => {
  const onChange = vi.fn();
  const run = setup(onChange);
  run(setComments([{ id: "a", from: 7, to: 12 }]));
  expect(onChange).not.toHaveBeenCalled();

  view.dispatch(view.state.tr.insertText(">> ", 1)); // before: "world" is now 10–15
  view.dispatch(view.state.tr.insertText("_", 10)); // at its start: outside
  view.dispatch(view.state.tr.insertText("!", 16)); // at its end: outside
  view.dispatch(view.state.tr.insertText("-", 13)); // inside: it grows
  expect(ranges()).toEqual([{ id: "a", from: 11, to: 17, orphaned: false }]);
  expect(view.state.doc.textBetween(11, 17)).toBe("wo-rld");
  expect(onChange).toHaveBeenLastCalledWith(commentsOf(view.state));
});

test("deleting a comment's text orphans it rather than dropping it", () => {
  const onChange = vi.fn();
  const run = setup(onChange);
  expect(run(addComment("a", 7, 12))).toBe(true);
  expect(run(addComment("empty", 3, 3))).toBe(false);

  view.dispatch(view.state.tr.delete(6, 12));
  expect(ranges()).toEqual([{ id: "a", from: 6, to: 6, orphaned: true }]);
  expect(onChange).toHaveBeenLastCalledWith([{ id: "a", from: 6, to: 6, orphaned: true }]);
  expect(commentsAt(view.state, 6)).toEqual([]);
  expect(view.dom.querySelector("[data-comment]")).toBeNull();

  run(removeComment("a"));
  expect(onChange).toHaveBeenLastCalledWith([]);
});

test("undoing the delete puts an orphaned comment back on its text; redoing orphans it again", () => {
  const run = setup();
  run(addComment("a", 8, 10)); // "or" in "world"
  view.dispatch(view.state.tr.delete(6, 12));
  expect(ranges()).toEqual([{ id: "a", from: 6, to: 6, orphaned: true }]);
  undo(view.state, view.dispatch);
  expect(ranges()).toEqual([{ id: "a", from: 8, to: 10, orphaned: false }]);
  expect(view.state.doc.textBetween(8, 10)).toBe("or");
  redo(view.state, view.dispatch);
  expect(ranges()).toEqual([{ id: "a", from: 6, to: 6, orphaned: true }]);
  // Typing where the text was doesn't bring it back.
  view.dispatch(view.state.tr.insertText("new world", 6));
  expect(ranges()[0]!.orphaned).toBe(true);
});

test("overlapping comments split into pieces that list each one; the active one is marked", () => {
  const run = setup();
  run(
    setComments([
      { id: "a", from: 1, to: 9 },
      { id: "b", from: 7, to: 12 },
    ]),
  );
  run(setActiveComment("b"));
  const pieces = [...view.dom.querySelectorAll("[data-comment]")].map((el) => [
    el.textContent,
    el.getAttribute("data-comment-ids"),
    el.hasAttribute("data-active"),
  ]);
  expect(pieces).toEqual([
    ["hello ", "a", false],
    ["wo", "a b", true],
    ["rld", "b", true],
  ]);
});

test("clicking commented text makes its shortest comment active; clicking other text clears it", () => {
  const run = setup();
  run(
    setComments([
      { id: "long", from: 1, to: 9 },
      { id: "short", from: 7, to: 9 },
    ]),
  );
  const click = (pos: number) => view.someProp("handleClick", (f) => f(view, pos, new MouseEvent("click")));
  const active = () => [...view.dom.querySelectorAll("[data-active]")].map((el) => el.textContent).join("|");
  click(8);
  expect(active()).toBe("wo");
  click(3);
  expect(active()).toBe("hello |wo");
  click(11);
  expect(active()).toBe("");
});
