import { defineMode, type EditorMode, setMode, union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/basic";
import { redo, undo } from "@editor-components/extensions/history";
import { collabPeers, type Peer, setup } from "@editor-components/test-utils";
import { sendableSteps } from "prosemirror-collab";
import { closeHistory, undoDepth } from "prosemirror-history";
import type { Command, Transaction } from "prosemirror-state";
import { afterEach, expect, test } from "vitest";
import {
  acceptAllChanges,
  acceptChange,
  changesOf,
  defineReview,
  defineSuggestions,
  hideReview,
  proposeEdit,
  rejectAllChanges,
  rejectChange,
  showReview,
} from "../src";
import { reviewBaseOf } from "../src/review";

const extension = union(defineBasicExtension(), defineReview(), defineMode("edit"));
let current: ReturnType<typeof setup> | undefined;
afterEach(() => current?.destroy());

const ids = () => changesOf(current!.view.state).map((c) => c.id);

test("accepts and edits undo and redo in the order they were made", () => {
  current = setup(extension, "<p>Hello brave world</p><p>Other</p>");
  const { run, view, doc } = current;
  run(showReview("<p>Hello world</p><p>Other</p>"));
  run(acceptChange("changed:0:0"));
  expect(ids()).toEqual([]);
  view.dispatch(view.state.tr.insertText("!", view.state.doc.content.size - 1));
  expect(ids()).toEqual(["changed:1:1"]);
  // The edit first, then the accept.
  run(undo);
  expect(doc()).toBe('doc(paragraph("Hello brave world"), paragraph("Other"))');
  expect(ids()).toEqual([]);
  run(undo);
  expect(ids()).toEqual(["changed:0:0"]);
  // And again, the other way.
  run(redo);
  expect(ids()).toEqual([]);
  run(redo);
  expect(doc()).toBe('doc(paragraph("Hello brave world"), paragraph("Other!"))');
  expect(ids()).toEqual(["changed:1:1"]);
});

test("an edit made right after an accept is its own undo step, not grouped with the typing before", () => {
  current = setup(extension, "<p>Hello brave world</p><p>Other</p>");
  const { run, view, doc } = current;
  run(showReview("<p>Hello world</p><p>Other</p>"));
  const end = () => view.state.doc.content.size - 1;
  view.dispatch(view.state.tr.insertText(" a", end()));
  run(acceptAllChanges);
  view.dispatch(view.state.tr.insertText(" b", end()));
  run(undo);
  expect(doc()).toBe('doc(paragraph("Hello brave world"), paragraph("Other a"))');
  run(undo);
  expect(ids()).toEqual(["changed:0:0", "changed:1:1"]);
  run(undo);
  expect(doc()).toBe('doc(paragraph("Hello brave world"), paragraph("Other"))');
});

test("accepting changes no document: no step, no doc change, nothing for a listener or a peer", () => {
  current = setup(extension, "<p>Hello brave world</p>");
  const { run, view } = current;
  run(showReview("<p>Hello world</p>"));
  const made: Transaction[] = [];
  acceptChange("changed:0:0")(view.state, (tr) => void made.push(tr));
  expect(made).toHaveLength(1);
  expect(made[0]!.steps).toHaveLength(0);
  expect(made[0]!.docChanged).toBe(false);
});

test("in the comment and view modes, accepting and its undo work; rejecting a reviewed block answers false", () => {
  for (const mode of ["comment", "view"] satisfies EditorMode[]) {
    current = setup(extension, "<p>Hello brave world</p>");
    const { run, view, doc } = current;
    run(showReview("<p>Hello world</p>"));
    view.updateState(setMode(view.state, mode));
    expect(run(rejectChange("changed:0:0"))).toBe(false);
    expect(rejectChange("changed:0:0")(view.state)).toBe(false);
    expect(run(rejectAllChanges)).toBe(false);
    expect(rejectAllChanges(view.state)).toBe(false);
    expect(run(acceptChange("changed:0:0"))).toBe(true);
    expect(ids()).toEqual([]);
    expect(run(undo)).toBe(true);
    expect(ids()).toEqual(["changed:0:0"]);
    expect(run(redo)).toBe(true);
    expect(ids()).toEqual([]);
    expect(doc()).toBe('doc(paragraph("Hello brave world"))');
    current.destroy();
    current = undefined;
  }
});

test("an edit after undoing an accept ends its redo, as it ends the document's", () => {
  current = setup(extension, "<p>Hello brave world</p><p>Other</p>");
  const { run, view } = current;
  run(showReview("<p>Hello world</p><p>Other</p>"));
  run(acceptChange("changed:0:0"));
  run(undo);
  view.dispatch(view.state.tr.insertText("!", view.state.doc.content.size - 1));
  expect(run(redo)).toBe(false);
  expect(ids()).toEqual(["changed:0:0", "changed:1:1"]);
});

test("a new review, or hiding it, starts the accepts' history again: undo goes on to the document's edits", () => {
  current = setup(extension, "<p>Hello brave world</p>");
  const { run, view, doc } = current;
  view.dispatch(view.state.tr.insertText("!", view.state.doc.content.size - 1));
  run(showReview("<p>Hello world</p>"));
  run(acceptChange("changed:0:0"));
  run(showReview("<p>Hello</p>"));
  run(undo);
  expect(doc()).toBe('doc(paragraph("Hello brave world"))');
  expect(reviewBaseOf(view.state)?.textContent).toBe("Hello");
  run(hideReview);
  run(redo);
  expect(doc()).toBe('doc(paragraph("Hello brave world!"))');
});

test("random accepts, edits, undos and redos, all undone, give back the document and the base", () => {
  let seed = 5;
  const random = (n: number) => {
    seed = (seed * 1103515245 + 12345) % 2 ** 31;
    return seed % n;
  };
  for (let round = 0; round < 60; round++) {
    current = setup(extension, "<p>one</p><p>two</p><p>three</p>");
    const { run, view } = current;
    const before = view.state.doc;
    // Edits made before the review, so the review has changes to accept.
    view.dispatch(view.state.tr.insertText("x", 2).insertText("y", 8));
    run(showReview(before));
    const base = reviewBaseOf(view.state)!;
    for (let i = 0; i < 15; i++) {
      const choice = random(5);
      const changes = changesOf(view.state);
      if (choice === 0 && changes.length) run(acceptChange(changes[random(changes.length)]!.id));
      else if (choice === 1) {
        const at = 1 + random(view.state.doc.content.size - 1);
        const $at = view.state.doc.resolve(at);
        if ($at.parent.inlineContent) view.dispatch(view.state.tr.insertText(String(i), at));
      } else if (choice === 2) run(undo);
      else if (choice === 3) run(redo);
      else if (changes.length) run(acceptAllChanges);
    }
    while (run(undo));
    expect(view.state.doc.toString(), `round ${round}`).toBe(before.toString());
    // Each accept was undone with the edits around it: the base is where the review began.
    expect(reviewBaseOf(view.state)!.eq(base), `round ${round}`).toBe(true);
    current.destroy();
    current = undefined;
  }
});

/** Run a command as a peer would. */
const on = (peer: Peer, command: Command) =>
  peer.edit((state) => {
    let made: Transaction | undefined;
    if (!command(state, (tr) => void (made = tr))) throw new Error("The command failed");
    return made!;
  });

test("with prosemirror-collab, an accept sends nothing, so a peer without review takes in the edits around it", () => {
  const {
    peers: [a, b],
    sync,
  } = collabPeers("<p>Hello brave world</p><p>Other</p>", { a: extension, b: defineBasicExtension() });
  on(a!, showReview("<p>Hello world</p><p>Other</p>"));
  on(a!, acceptChange("changed:0:0"));
  expect(sendableSteps(a!.state)).toBeNull();
  b!.edit((s) => s.tr.insertText("!", s.doc.content.size - 1));
  // A peer without the review package would throw on a step it doesn't know.
  expect(() => sync()).not.toThrow();
  expect(a!.state.doc.toJSON()).toEqual(b!.state.doc.toJSON());
  expect(changesOf(a!.state).map((c) => c.id)).toEqual(["changed:1:1"]);
  // The other peer's edit isn't in this one's history: undo takes the accept back.
  on(a!, undo);
  expect(changesOf(a!.state).map((c) => c.id)).toEqual(["changed:0:0", "changed:1:1"]);
  on(a!, redo);
  on(a!, (s, d) => (d?.(s.tr.insertText("?", 1)), true));
  b!.edit((s) => s.tr.insertText("#", 1));
  sync();
  expect(a!.state.doc.toJSON()).toEqual(b!.state.doc.toJSON());
  expect(a!.state.doc.firstChild!.textContent).toMatch(/^(#\?|\?#)Hello brave world$/);
});

test("past the history's depth, where it cuts its oldest events, an accept still undoes after the edits made since", () => {
  // In either order of extensions: the review reads the history after each transaction.
  for (const ext of [extension, union(defineReview(), defineBasicExtension(), defineMode("edit"))]) {
    current?.destroy();
    current = setup(ext, "<p>Hello brave world</p><p>Other</p>");
    const { run, view } = current;
    const end = () => view.state.doc.content.size - 1;
    run(showReview("<p>Hello world</p><p>Other</p>"));
    for (let i = 0; i < 230; i++) view.dispatch(closeHistory(view.state.tr.insertText("a", end())));
    run(acceptChange("changed:0:0"));
    for (let i = 0; i < 21; i++) view.dispatch(closeHistory(view.state.tr.insertText("b", end())));
    // Each undo takes back the last edit, the accept staying, until the edits since it are gone.
    for (let left = 20; left >= 0; left--) {
      run(undo);
      expect(view.state.doc.lastChild!.textContent).toBe(`Other${"a".repeat(230)}${"b".repeat(left)}`);
      expect(ids()).not.toContain("changed:0:0");
    }
    run(undo);
    expect(ids()).toContain("changed:0:0");
    expect(view.state.doc.lastChild!.textContent).toBe(`Other${"a".repeat(230)}`);
  }
});

test("with prosemirror-collab, a local edit a peer's change drops from the history doesn't let an accept undo ahead of a later edit", () => {
  const {
    peers: [b, a],
    sync,
  } = collabPeers("<p>Hello brave world</p><p>Other</p><p>Third</p>", { b: extension, a: extension });
  on(a!, showReview("<p>Hello world</p><p>Other</p><p>Third</p>"));
  const endOf = (index: number) => (s: { doc: Peer["state"]["doc"] }) => {
    let pos = 0;
    for (let i = 0; i <= index; i++) pos += s.doc.child(i).nodeSize;
    return pos - 1;
  };
  a!.edit((s) => closeHistory(s.tr.insertText("X", endOf(2)(s))));
  on(a!, acceptChange("changed:0:0"));
  a!.edit((s) => closeHistory(s.tr.insertText("Y", endOf(1)(s))));
  // b takes out the paragraph X went into: X's step no longer applies, and a's history drops it.
  b!.edit((s) => s.tr.delete(endOf(2)(s) - 6, endOf(2)(s) + 1));
  const before = undoDepth(a!.state);
  sync();
  expect(a!.state.doc.toJSON()).toEqual(b!.state.doc.toJSON());
  expect(undoDepth(a!.state)).toBe(before - 1);
  // The last edit first: Y goes, and the accept stays.
  on(a!, undo);
  expect(a!.state.doc.child(1).textContent).toBe("Other");
  expect(changesOf(a!.state).map((c) => c.id)).not.toContain("changed:0:0");
  on(a!, undo);
  expect(changesOf(a!.state).map((c) => c.id)).toContain("changed:0:0");
});

test("acceptAllChanges with suggestions and reviewed blocks: undo takes the blocks back first, then the suggestions, each step a state that was", () => {
  current = setup(union(defineBasicExtension(), defineReview(), defineSuggestions(), defineMode("edit")), "<p>Hello brave world</p><p>Other</p>");
  const { run, view } = current;
  run(showReview("<p>Hello world</p><p>Other</p>"));
  run(proposeEdit((state, dispatch) => (dispatch?.(state.tr.insertText("!", state.doc.content.size - 1)), true)));
  const kinds = () => changesOf(view.state).map((c) => c.source);
  const start = kinds();
  expect(start).toContain("suggestion");
  run(acceptAllChanges);
  expect(kinds()).toEqual([]);
  // The blocks' accept was last: undone, the reviewed blocks show against the accepted suggestion's text.
  run(undo);
  expect(view.state.doc.lastChild!.textContent).toBe("Other!");
  expect(kinds()).toEqual(["diff", "diff"]);
  run(undo);
  expect(kinds()).toEqual(start);
});
