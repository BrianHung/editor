import { type Command, type EditorMode, mode, Prec, redo, undo, union } from "@editor-components/core";
import { basicSetup } from "@editor-components/basic";
import { collabPeers, type Peer, setup, tagged } from "@editor-components/test-utils";
import { sendableSteps } from "prosemirror-collab";
import { history } from "@editor-components/extensions/history";
import type { Transaction } from "prosemirror-state";
import { afterEach, expect, test } from "vitest";
import { review, suggestions } from "../src";
import { reviewBaseOf } from "../src/review";
import { reviewOf } from "../src/state";

const docs = tagged(union(basicSetup(), review(), suggestions()));

const extension = union(basicSetup(), review(), mode({ mode: "edit" }));
let current: ReturnType<typeof setup> | undefined;
afterEach(() => current?.destroy());

const ids = () => review.changesOf(current!.view.state).map((c) => c.id);

test("accepts and edits undo and redo in the order they were made", () => {
  current = setup(extension, docs.doc(docs.p("Hello brave world"), docs.p("Other")));
  const { run, view, doc } = current;
  run(review.show("<p>Hello world</p><p>Other</p>"));
  run(review.accept("changed:0:0"));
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

test("⌘Z and ⌘⇧Z step through edits and accepts in order", () => {
  // edit, accept, edit: ⌘Z takes back the last edit, the accept, then the first edit, and ⌘⇧Z makes them again in order
  current = setup(extension, docs.doc(docs.p("Hello brave world"), docs.p("Other")));
  const { run, view, doc } = current;
  run(review.show("<p>Hello world</p><p>Other</p>"));
  const end = () => view.state.doc.content.size - 1;
  view.dispatch(view.state.tr.insertText(" a", end()));
  run(review.acceptAll);
  view.dispatch(view.state.tr.insertText(" b", end()));
  run(undo);
  expect(doc()).toBe('doc(paragraph("Hello brave world"), paragraph("Other a"))');
  expect(ids()).toEqual([]);
  // The document is back where the accept was made, so the accept is next.
  run(undo);
  expect(doc()).toBe('doc(paragraph("Hello brave world"), paragraph("Other a"))');
  expect(ids()).toEqual(["changed:0:0", "changed:1:1"]);
  run(undo);
  expect(doc()).toBe('doc(paragraph("Hello brave world"), paragraph("Other"))');
  expect(ids()).toEqual(["changed:0:0"]);
  run(redo);
  expect(ids()).toEqual(["changed:0:0", "changed:1:1"]);
  run(redo);
  expect(ids()).toEqual([]);
  run(redo);
  expect(doc()).toBe('doc(paragraph("Hello brave world"), paragraph("Other a b"))');
  expect(ids()).toEqual(["changed:1:1"]);
});

test("undo after review.acceptAll steps back in order", () => {
  // review.acceptAll making suggestions right after an accept: ⌘Z takes back its accept, the suggestions, then the accept before
  current = setup(union(extension, suggestions()), docs.doc(docs.p("Hello brave world"), docs.p("Other"), docs.p("Third x")));
  const { run, view, doc } = current;
  run(review.show("<p>Hello world</p><p>Other</p><p>Third</p>"));
  run(suggestions.propose((state, dispatch) => (dispatch?.(state.tr.insertText("!", 13)), true)));
  run(review.accept("changed:2:2"));
  run(review.acceptAll);
  const accepted = view.state.doc;
  run(undo);
  expect(view.state.doc.eq(accepted)).toBe(true);
  // The suggestions' edit came after the first accept, so it goes before it.
  run(undo);
  expect(doc()).toContain("insertion");
  expect(reviewBaseOf(view.state)!.lastChild!.textContent).toBe("Third x");
  run(undo);
  expect(reviewBaseOf(view.state)!.lastChild!.textContent).toBe("Third");
});

test("redo replays an earlier edit before an undone accept", () => {
  // an accept taken back, then an edit made before it: redo makes the edit again first, then the accept
  current = setup(extension, docs.doc(docs.p("Hello brave world"), docs.p("Other")));
  const { run, view, doc } = current;
  view.dispatch(view.state.tr.insertText(" a", view.state.doc.content.size - 1));
  run(review.show("<p>Hello world</p><p>Other</p>"));
  run(review.accept("changed:0:0"));
  run(undo);
  run(undo);
  expect(ids()).toEqual(["changed:0:0"]);
  run(redo);
  expect(doc()).toBe('doc(paragraph("Hello brave world"), paragraph("Other a"))');
  expect(ids()).toEqual(["changed:0:0", "changed:1:1"]);
  run(redo);
  expect(ids()).toEqual(["changed:1:1"]);
});

test("undoAcceptChange and redoAcceptChange use the last accept", () => {
  // undoAcceptChange and redoAcceptChange take back and make again the last accept, whatever was done since
  current = setup(extension, docs.doc(docs.p("Hello brave world"), docs.p("Other")));
  const { run, view, doc } = current;
  run(review.show("<p>Hello world</p><p>Other</p>"));
  run(review.accept("changed:0:0"));
  view.dispatch(view.state.tr.insertText("!", view.state.doc.content.size - 1));
  expect(run(review.undoAccept)).toBe(true);
  expect(ids()).toEqual(["changed:0:0", "changed:1:1"]);
  expect(doc()).toBe('doc(paragraph("Hello brave world"), paragraph("Other!"))');
  expect(run(review.undoAccept)).toBe(false);
  expect(run(review.redoAccept)).toBe(true);
  expect(ids()).toEqual(["changed:1:1"]);
  expect(run(review.redoAccept)).toBe(false);
});

test("accepting changes no document", () => {
  // accepting changes no document: no step, no doc change, nothing for a listener or a peer
  current = setup(extension, docs.doc(docs.p("Hello brave world")));
  const { run, view } = current;
  run(review.show("<p>Hello world</p>"));
  const made: Transaction[] = [];
  review.accept("changed:0:0")(view.state, (tr) => void made.push(tr));
  expect(made).toHaveLength(1);
  expect(made[0]!.steps).toHaveLength(0);
  expect(made[0]!.docChanged).toBe(false);
});

test("accept and undo work in comment and view modes", () => {
  // in the comment and view modes, accepting and its undo work; rejecting a reviewed block answers false
  for (const editorMode of ["comment", "view"] satisfies EditorMode[]) {
    current = setup(extension, docs.doc(docs.p("Hello brave world")));
    const { run, view, doc } = current;
    run(review.show("<p>Hello world</p>"));
    mode.set(editorMode)(view.state, view.dispatch);
    expect(run(review.reject("changed:0:0"))).toBe(false);
    expect(review.reject("changed:0:0")(view.state)).toBe(false);
    expect(run(review.rejectAll)).toBe(false);
    expect(review.rejectAll(view.state)).toBe(false);
    expect(run(review.accept("changed:0:0"))).toBe(true);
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

test("an edit after undoing an accept ends its redo", () => {
  current = setup(extension, docs.doc(docs.p("Hello brave world"), docs.p("Other")));
  const { run, view } = current;
  run(review.show("<p>Hello world</p><p>Other</p>"));
  run(review.accept("changed:0:0"));
  run(undo);
  view.dispatch(view.state.tr.insertText("!", view.state.doc.content.size - 1));
  expect(run(redo)).toBe(false);
  expect(ids()).toEqual(["changed:0:0", "changed:1:1"]);
});

test("a new or hidden review restarts the accept history", () => {
  // a new review, or hiding it, starts the accepts' history again: undo goes on to the document's edits
  current = setup(extension, docs.doc(docs.p("Hello brave world")));
  const { run, view, doc } = current;
  view.dispatch(view.state.tr.insertText("!", view.state.doc.content.size - 1));
  run(review.show("<p>Hello world</p>"));
  run(review.accept("changed:0:0"));
  run(review.show("<p>Hello</p>"));
  run(undo);
  expect(doc()).toBe('doc(paragraph("Hello brave world"))');
  expect(reviewBaseOf(view.state)?.textContent).toBe("Hello");
  run(review.hide);
  run(redo);
  expect(doc()).toBe('doc(paragraph("Hello brave world!"))');
});

test("random accept histories undo to document and base", () => {
  // random accepts, edits, undos and redos, all undone, give back the document and the base
  let seed = 5;
  const random = (n: number) => {
    seed = (seed * 1103515245 + 12345) % 2 ** 31;
    return seed % n;
  };
  for (let round = 0; round < 60; round++) {
    current = setup(extension, docs.doc(docs.p("one"), docs.p("two"), docs.p("three")));
    const { run, view } = current;
    const before = view.state.doc;
    // Edits made before the review, so the review has changes to accept.
    view.dispatch(view.state.tr.insertText("x", 2).insertText("y", 8));
    run(review.show(before));
    const base = reviewBaseOf(view.state)!;
    for (let i = 0; i < 15; i++) {
      const choice = random(5);
      const changes = review.changesOf(view.state);
      if (choice === 0 && changes.length) run(review.accept(changes[random(changes.length)]!.id));
      else if (choice === 1) {
        const at = 1 + random(view.state.doc.content.size - 1);
        const $at = view.state.doc.resolve(at);
        if ($at.parent.inlineContent) view.dispatch(view.state.tr.insertText(String(i), at));
      } else if (choice === 2) run(undo);
      else if (choice === 3) run(redo);
      else if (changes.length) run(review.acceptAll);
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

test("with collab, accepting sends nothing", () => {
  // with prosemirror-collab, an accept sends nothing, so a peer without review takes in the edits around it
  const {
    peers: [a, b],
    sync,
  } = collabPeers(({ doc, p }) => doc(p("Hello brave world"), p("Other")), { a: extension, b: basicSetup() });
  on(a!, review.show("<p>Hello world</p><p>Other</p>"));
  on(a!, review.accept("changed:0:0"));
  expect(sendableSteps(a!.state)).toBeNull();
  b!.edit((s) => s.tr.insertText("!", s.doc.content.size - 1));
  // A peer without the review package would throw on a step it doesn't know.
  expect(() => sync()).not.toThrow();
  expect(a!.state.doc.toJSON()).toEqual(b!.state.doc.toJSON());
  expect(review.changesOf(a!.state).map((c) => c.id)).toEqual(["changed:1:1"]);
  // The other peer's edit isn't in this one's history: undo takes the accept back.
  on(a!, undo);
  expect(review.changesOf(a!.state).map((c) => c.id)).toEqual(["changed:0:0", "changed:1:1"]);
  on(a!, redo);
  on(a!, (s, d) => (d?.(s.tr.insertText("?", 1)), true));
  b!.edit((s) => s.tr.insertText("#", 1));
  sync();
  expect(a!.state.doc.toJSON()).toEqual(b!.state.doc.toJSON());
  expect(a!.state.doc.firstChild!.textContent).toMatch(/^(#\?|\?#)Hello brave world$/);
});

test("the review doesn't read the history's state", () => {
  // the review doesn't read the history's state: with the history after it, at the lowest priority, ⌘Z still takes back an accept
  current = setup(union(review(), mode({ mode: "edit" }), Prec.lowest(basicSetup())), docs.doc(docs.p("Hello brave world"), docs.p("Other")));
  const { run, view } = current;
  run(review.show("<p>Hello world</p><p>Other</p>"));
  view.dispatch(view.state.tr.insertText("!", view.state.doc.content.size - 1));
  run(review.accept("changed:0:0"));
  run(undo);
  expect(ids()).toEqual(["changed:0:0", "changed:1:1"]);
  expect(view.state.doc.lastChild!.textContent).toBe("Other!");
});

test("past the history depth an accept still undoes", () => {
  current = setup(extension, docs.doc(docs.p("Hello brave world"), docs.p("Other")));
  const { run, view } = current;
  const end = () => view.state.doc.content.size - 1;
  run(review.show("<p>Hello world</p><p>Other</p>"));
  for (let i = 0; i < 230; i++) view.dispatch(history.isolate(view.state.tr.insertText("a", end())));
  run(review.accept("changed:0:0"));
  for (let i = 0; i < 21; i++) view.dispatch(history.isolate(view.state.tr.insertText("b", end())));
  for (let left = 20; left >= 0; left--) {
    run(undo);
    expect(view.state.doc.lastChild!.textContent).toBe(`Other${"a".repeat(230)}${"b".repeat(left)}`);
    expect(ids()).not.toContain("changed:0:0");
  }
  // On through what the history kept of the edits before it, then the accept.
  while (history.undoDepth(view.state) > 0) {
    run(undo);
    expect(ids()).not.toContain("changed:0:0");
  }
  run(undo);
  expect(ids()).toContain("changed:0:0");
});

test("a dropped local edit can't let an accept jump ahead", () => {
  // with prosemirror-collab, a local edit a peer's change drops from the history doesn't let an accept undo ahead of a later edit
  const {
    peers: [b, a],
    sync,
  } = collabPeers(({ doc, p }) => doc(p("Hello brave world"), p("Other"), p("Third")), { b: extension, a: extension });
  on(a!, review.show("<p>Hello world</p><p>Other</p><p>Third</p>"));
  const endOf = (index: number) => (s: { doc: Peer["state"]["doc"] }) => {
    let pos = 0;
    for (let i = 0; i <= index; i++) pos += s.doc.child(i).nodeSize;
    return pos - 1;
  };
  a!.edit((s) => history.isolate(s.tr.insertText("X", endOf(2)(s))));
  on(a!, review.accept("changed:0:0"));
  a!.edit((s) => history.isolate(s.tr.insertText("Y", endOf(1)(s))));
  // b takes out the paragraph X went into: X's step no longer applies, and a's history drops it.
  b!.edit((s) => s.tr.delete(endOf(2)(s) - 6, endOf(2)(s) + 1));
  sync();
  expect(a!.state.doc.toJSON()).toEqual(b!.state.doc.toJSON());
  // The last edit first: Y goes, and the accept stays.
  on(a!, undo);
  expect(a!.state.doc.child(1).textContent).toBe("Other");
  expect(review.changesOf(a!.state).map((c) => c.id)).not.toContain("changed:0:0");
  on(a!, undo);
  expect(review.changesOf(a!.state).map((c) => c.id)).toContain("changed:0:0");
});

test("random histories keep accepts and edits in order", () => {
  // random accepts, edits, undos and redos: an accept is never taken back by ⌘Z ahead of an edit made after it, nor made again by ⌘⇧Z ahead of an edit undone before it
  let seed = 31;
  const random = (n: number) => {
    seed = (seed * 1103515245 + 12345) % 2 ** 31;
    return seed % n;
  };
  for (let round = 0; round < 150; round++) {
    current = setup(extension, docs.doc(docs.p("one"), docs.p("two"), docs.p("three"), docs.p("four")));
    const { run, view } = current;
    const before = view.state.doc;
    view.dispatch(view.state.tr.insertText("x", 2).insertText("y", 8).insertText("z", 14));
    run(review.show(before));
    const base = reviewBaseOf(view.state)!;
    // The document's undo depth when each accept was made, and its redo depth when each was taken back.
    const made: number[] = [];
    const takenBack: number[] = [];
    for (let i = 0; i < 40; i++) {
      const where = `round ${round}, step ${i}`;
      const shown = reviewOf(view.state)!;
      const [depth, redone] = [history.undoDepth(view.state), history.redoDepth(view.state)];
      const changes = review.changesOf(view.state);
      const choice = random(6);
      if (choice === 0 && changes.length) run(review.accept(changes[random(changes.length)]!.id));
      else if (choice === 1 && changes.length) run(review.acceptAll);
      else if (choice === 2) {
        const at = 1 + random(view.state.doc.content.size - 1);
        if (view.state.doc.resolve(at).parent.inlineContent) view.dispatch(view.state.tr.insertText(String(i % 10), at));
      } else if (choice === 3) run(undo);
      else if (choice === 4) run(redo);
      else run(random(2) ? review.undoAccept : review.redoAccept);
      const after = reviewOf(view.state)!;
      if (after.done.length > shown.done.length && !after.undone.length && shown.undone.length !== after.undone.length + 1) {
        // An accept.
        made.push(depth);
      } else if (after.done.length < shown.done.length) {
        if (choice === 3) expect(history.undoDepth(view.state), where).toBeLessThanOrEqual(made.at(-1)!);
        made.pop();
        takenBack.push(redone);
      } else if (after.undone.length < shown.undone.length && after.done.length > shown.done.length) {
        if (choice === 4) expect(history.redoDepth(view.state), where).toBeLessThanOrEqual(takenBack.at(-1)!);
        takenBack.pop();
        made.push(depth);
      }
      if (!after.undone.length) takenBack.length = 0;
    }
    while (run(undo));
    expect(view.state.doc.toString(), `round ${round}`).toBe(before.toString());
    expect(reviewBaseOf(view.state)!.eq(base), `round ${round}`).toBe(true);
    current.destroy();
    current = undefined;
  }
});

test("review.acceptAll undoes blocks, then suggestions", () => {
  // review.acceptAll with suggestions and reviewed blocks: undo takes the blocks back first, then the suggestions, each step a state that was
  current = setup(union(basicSetup(), review(), suggestions(), mode({ mode: "edit" })), docs.doc(docs.p("Hello brave world"), docs.p("Other")));
  const { run, view } = current;
  run(review.show("<p>Hello world</p><p>Other</p>"));
  run(suggestions.propose((state, dispatch) => (dispatch?.(state.tr.insertText("!", state.doc.content.size - 1)), true)));
  const kinds = () => review.changesOf(view.state).map((c) => c.source);
  const start = kinds();
  expect(start).toContain("suggestion");
  run(review.acceptAll);
  expect(kinds()).toEqual([]);
  // The blocks' accept was last: undone, the reviewed blocks show against the accepted suggestion's text.
  run(undo);
  expect(view.state.doc.lastChild!.textContent).toBe("Other!");
  expect(kinds()).toEqual(["diff", "diff"]);
  run(undo);
  expect(kinds()).toEqual(start);
});

test("undoing everything passes only through real states", () => {
  // random accepts, edits, suggestions, undos and redos: undoing everything passes only through states that were
  let seed = 99;
  const random = (n: number) => {
    seed = (seed * 1103515245 + 12345) % 2 ** 31;
    return seed % n;
  };
  for (const suggesting of [false, true]) {
    for (let round = 0; round < 200; round++) {
      current = setup(union(extension, ...(suggesting ? [suggestions()] : [])), docs.doc(docs.p("one"), docs.p("two"), docs.p("three"), docs.p("four")));
      const { run, view } = current;
      const place = () => `${view.state.doc} against ${reviewBaseOf(view.state)}`;
      const before = view.state.doc;
      view.dispatch(view.state.tr.insertText("x", 2).insertText("y", 8).insertText("z", 14).setMeta("addToHistory", false));
      run(review.show(before));
      const start = place();
      const seen = new Set([start]);
      const log: string[] = [];
      const inline = () => {
        const at = 1 + random(view.state.doc.content.size - 1);
        return view.state.doc.resolve(at).parent.inlineContent ? at : null;
      };
      for (let i = 0; i < 12; i++) {
        const changes = review.changesOf(view.state);
        const choice = random(suggesting ? 6 : 5);
        if (choice === 0 && changes.length) run(review.accept(changes[random(changes.length)]!.id));
        else if (choice === 1 && changes.length) {
          // Accepting every change at once takes back the blocks, then the suggestions: the state between is new.
          const base = reviewBaseOf(view.state);
          run(review.acceptAll);
          seen.add(`${view.state.doc} against ${base}`);
        } else if (choice === 2) {
          const at = inline();
          if (at) view.dispatch(view.state.tr.insertText(String(i % 10), at));
        } else if (choice === 3) run(undo);
        else if (choice === 4) run(redo);
        else {
          const at = inline();
          if (at) run(suggestions.propose((state, dispatch) => (dispatch?.(state.tr.insertText("S", at)), true)));
        }
        log.push(`${choice}`);
        seen.add(place());
      }
      for (let n = 0; n < 100 && run(undo); n++) expect(seen.has(place()), `${suggesting ? "suggesting, " : ""}round ${round}: ${log.join(" ")}`).toBe(true);
      expect(place()).toBe(start);
      current.destroy();
    }
  }
});
