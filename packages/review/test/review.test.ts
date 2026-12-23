import { Command, createState, mode, nodeAttr, parseContent, redo, undo, union } from "@editor-components/core";
import { basicSetup } from "@editor-components/basic";
import { collabPeers, setup, tagged } from "@editor-components/test-utils";
import type { Node } from "prosemirror-model";
import type { EditorState, Transaction } from "prosemirror-state";
import { Decoration, type DecorationSet } from "prosemirror-view";
import { afterEach, expect, test, vi } from "vitest";
import { review, suggestions } from "../src";
import { diffBlocks, reviewBaseOf } from "#internal";

const docs = tagged(union(basicSetup(), review(), suggestions()));

const extension = union(basicSetup(), review());
const schema = createState(extension).schema;
const doc = (html: string, s = schema) => parseContent(s, html);

let current: ReturnType<typeof setup> | undefined;
afterEach(() => current?.destroy());

test("diffBlocks matches by id, else by content", () => {
  // diffBlocks matches blocks by id where they have one and by content otherwise, with the words that changed
  const before = doc("<p>Keep</p><p>The quick fox</p><h2>Gone</h2><p>End</p>");
  const after = doc("<p>Keep</p><p>The slow fox jumps</p><p>End</p><p>New</p>");
  const changes = diffBlocks(before, after);
  expect(changes.map((c) => c.kind)).toEqual(["changed", "deleted", "inserted"]);

  const edit = changes[0]!;
  const words = (c: (typeof edit.text)[number]) =>
    c.kind === "inserted" ? after.textBetween(c.after.from, c.after.to) : before.textBetween(c.before.from, c.before.to);
  expect(edit.text.map((t) => `${t.kind} ${JSON.stringify(words(t))}`)).toEqual(['deleted "quick"', 'inserted "slow"', 'inserted " jumps"']);
  expect(before.nodeAt(changes[1]!.before.from)!.textContent).toBe("Gone");
  expect(after.nodeAt(changes[2]!.after.from)!.textContent).toBe("New");

  // Blocks with ids are matched by id: an edit keeps its id, a move is a removal and an insertion.
  const ids = createState(union(basicSetup(), nodeAttr.of({ type: "*", attr: "id", default: null, toDOM: "data-id" }))).schema;
  const moved = diffBlocks(
    doc('<p data-id="a">One</p><p data-id="b">Two</p><p data-id="c">Three</p>', ids),
    doc('<p data-id="b">Two!</p><p data-id="c">Three</p><p data-id="a">One</p>', ids),
  );
  expect(moved.map((c) => c.id)).toEqual(["deleted:a", "changed:b", "inserted:a"]);
  // A block without an id (a divider, say) doesn't stop the rest matching by theirs.
  const withRule = doc('<p data-id="a">One</p><hr><p data-id="b">Two</p>', ids);
  expect(diffBlocks(withRule, doc('<p data-id="a">One!</p><hr><p data-id="b">Two</p>', ids)).map((c) => c.id)).toEqual(["changed:a"]);
});

test("the review draws changed blocks and words in place", () => {
  // the review is drawn in place: changed blocks and words marked, removed ones as read-only widgets
  current = setup(extension, docs.doc(docs.p("Hello brave world"), docs.p("Added")));
  current.run(review.show("<p>Hello world</p><p>Removed</p>"));
  const dom = current.view.dom;
  expect(dom.querySelector('[data-review="changed"] [data-review-text="inserted"]')!.textContent).toBe("brave ");
  expect(dom.querySelector('[data-review="inserted"]')!.textContent).toBe("Added");
  const deleted = dom.querySelector('[data-review="deleted"]') as HTMLElement;
  expect(deleted.textContent).toBe("Removed");
  expect(deleted.contentEditable).toBe("false");
});

test("rejecting restores in one step; accepting updates base", () => {
  // rejecting puts the old block back in one undoable step; accepting takes the change into the base
  current = setup(extension, docs.doc(docs.p("Hello brave world"), docs.p("Added")));
  const { run, view } = current;
  run(review.show("<p>Hello world</p><p>Removed</p>"));
  const ids = () => review.changesOf(view.state).map((c) => c.id);
  expect(ids()).toEqual(["changed:0:0", "deleted:1", "inserted:1"]);

  run(review.reject("changed:0:0"));
  expect(current.doc()).toBe('doc(paragraph("Hello world"), paragraph("Added"))');
  run(undo);
  expect(current.doc()).toBe('doc(paragraph("Hello brave world"), paragraph("Added"))');

  run(review.accept("inserted:1"));
  expect(ids()).toEqual(["changed:0:0", "deleted:1"]);
  expect(current.doc()).toBe('doc(paragraph("Hello brave world"), paragraph("Added"))');

  run(review.rejectAll);
  expect(current.doc()).toBe('doc(paragraph("Hello world"), paragraph("Removed"), paragraph("Added"))');
  expect(ids()).toEqual([]);
});

test("a reject right after typing is its own undo step", () => {
  // rejecting right after typing is its own undo step: undo takes back the reject and leaves the typing
  current = setup(extension, docs.doc(docs.p("Hello brave world"), docs.p("Added")));
  const { run, view } = current;
  run(review.show("<p>Hello world</p><p>Removed</p>"));
  // Typed in the changed block itself, so prosemirror-history would take the reject into its event.
  view.dispatch(view.state.tr.insertText("!", 18));
  run(review.reject(review.changesOf(view.state)[0]!.id));
  expect(current.doc()).toBe('doc(paragraph("Hello world"), paragraph("Added"))');
  run(undo);
  expect(current.doc()).toBe('doc(paragraph("Hello brave world!"), paragraph("Added"))');
});

test("random typing then reject: undo takes only the reject", () => {
  // random typing, each followed at once by rejecting a random change: one undo takes back only the reject
  let seed = 11;
  const random = (n: number) => {
    seed = (seed * 1103515245 + 12345) % 2 ** 31;
    return Math.floor((seed / 2 ** 31) * n);
  };
  for (let round = 0; round < 100; round++) {
    current?.destroy();
    current = setup(extension, docs.doc(docs.p("one two three"), docs.p("four"), docs.p("five six")));
    const { run, view } = current;
    run(review.show("<p>one three</p><p>seven</p><p>five six eight</p>"));
    const texts: number[] = [];
    view.state.doc.descendants((node, pos) => void (node.isTextblock && texts.push(pos + 1 + random(node.content.size + 1))));
    view.dispatch(view.state.tr.insertText("x", texts[random(texts.length)]!));
    const typed = view.state.doc;
    const changes = review.changesOf(view.state);
    if (!changes.length) continue;
    expect(run(review.reject(changes[random(changes.length)]!.id)), `round ${round}`).toBe(true);
    run(undo);
    expect(view.state.doc.eq(typed), `round ${round}`).toBe(true);
  }
});

test("review.select, review.next and review.previous survive peer edits", () => {
  // review.select moves by id and review.next/previous by order; another peer's edit keeps the current change
  const { peers, sync } = collabPeers(({ doc, p }) => doc(p("One"), p("Two!"), p("Three!")), { ada: extension, bob: extension });
  const [ada, bob] = peers as [(typeof peers)[0], (typeof peers)[0]];
  const run = (command: Command) => command(ada.state, (tr) => ada.edit(() => tr));
  run(review.show("<p>One</p><p>Two</p><p>Three</p>"));
  run(review.previous);
  expect(review.currentChangeOf(ada.state)?.id).toBe("changed:2:2");
  run(review.next);
  expect(review.currentChangeOf(ada.state)?.id).toBe("changed:1:1");
  bob.edit((state) => state.tr.insertText("Zero ", 1));
  sync();
  expect(review.currentChangeOf(ada.state)?.id).toBe("changed:1:1");
  expect(review.changesOf(ada.state).map((c) => c.id)).toEqual(["changed:0:0", "changed:1:1", "changed:2:2"]);
});

test("an edit redraws only the change it touched", () => {
  // an edit while a review is open draws again only the change it touched, and the drawing matches one made fresh
  const { view } = (current = setup(extension, docs.doc(docs.p("One fish"), docs.p("Two fish"), docs.p("Red fish"), docs.p("Blue fish"))));
  view.dispatch(view.state.tr.insertText("!", 9));
  review.show("<p>One fish</p><p>Two</p><p>Red fish</p><p>Blue fish</p><h2>Gone</h2>")(view.state, view.dispatch);
  const drawn = () =>
    Array.from(
      view.dom.querySelectorAll("[data-review],[data-review-text]"),
      (el) => `${el.getAttribute("data-review") ?? el.getAttribute("data-review-text")} ${el.textContent}`,
    );
  const made = vi.spyOn(Decoration, "node");
  // Typing in the fourth block, which the review shows as changed: only its decorations are made again.
  view.dispatch(view.state.tr.insertText("?", view.state.doc.content.size - 1));
  // (The view makes one of its own for the editor's attributes.)
  expect(made.mock.calls.map(([, , attrs]) => attrs["data-review-id"]).filter(Boolean)).toEqual(["changed:3:3"]);
  made.mockRestore();
  const incremental = drawn();
  review.show("<p>One fish</p><p>Two</p><p>Red fish</p><p>Blue fish</p><h2>Gone</h2>")(view.state, view.dispatch);
  expect(drawn()).toEqual(incremental);
});

test("suggestions and review changes form one list", () => {
  // one model: suggestions and a review's changes are listed, stepped through and accepted together
  current = setup(union(basicSetup(), review(), suggestions({ generateId: () => "s1" })), docs.doc(docs.p("One"), docs.p("Two!")));
  const { run, view } = current;
  run(review.show("<p>One</p><p>Two</p>"));
  run(suggestions.propose((state, dispatch) => (dispatch?.(state.tr.insertText("?", 4)), true)));
  // The suggestion is in the first block, so the review shows that block changed too.
  expect(review.changesOf(view.state).map((c) => [c.id, c.kind, c.source])).toEqual([
    ["changed:0:0", "replace", "diff"],
    ["s1", "insert", "suggestion"],
    ["changed:1:1", "replace", "diff"],
  ]);
  run(review.select("s1"));
  expect(review.currentChangeOf(view.state)?.id).toBe("s1");
  run(review.next);
  expect(review.currentChangeOf(view.state)?.id).toBe("changed:1:1");
  run(review.acceptAll);
  expect(review.changesOf(view.state)).toEqual([]);
  expect(view.state.doc.textContent).toBe("One?Two!");
});

/** The review's changes, as `diffBlocks` gives them: what a diff made fresh would say. */
const reviewed = (state: EditorState) =>
  review
    .changesOf(state)
    .filter((c) => c.source === "diff")
    .map((c) => `${c.id} ${c.from}-${c.to}`);
const fresh = (state: EditorState) => diffBlocks(reviewBaseOf(state)!, state.doc).map((c) => `${c.id} ${c.after.from}-${c.after.to}`);

/** The same document, every node a new object, as a binding that rebuilds it (y-prosemirror) gives it. */
const rebuilt = (node: Node) => node.type.schema.nodeFromJSON(node.toJSON());

test("an edit re-diffs only the blocks it wrote", () => {
  // an edit diffs again only the blocks it wrote, and the changes are those a fresh diff finds
  const base = "<p>one</p><p>two</p><p>three</p><p>four</p><p>five</p><p>six</p>";
  const { view, run } = (current = setup(extension, docs.doc(docs.p("one"), docs.p("two!"), docs.p("three"), docs.p("four"), docs.p("five?"), docs.p("six"))));
  run(review.show(base));
  const check = () => expect(reviewed(view.state)).toEqual(fresh(view.state));
  check();
  const edits: ((state: EditorState) => Transaction)[] = [
    (s) => s.tr.insertText("x", 2), // into an unchanged block
    (s) => s.tr.split(9), // a block split in two
    (s) => s.tr.delete(s.doc.child(0).nodeSize, s.doc.child(0).nodeSize + s.doc.child(1).nodeSize), // a block removed
    (s) => s.tr.join(s.doc.child(0).nodeSize), // two blocks joined
    (s) => s.tr.insertText("y", s.doc.content.size - 1), // at the end
    (s) => s.tr.addMark(1, 3, s.schema.marks.strong!.create()), // a mark only
    (s) => s.tr.insert(0, s.schema.nodes.paragraph!.create(null, s.schema.text("zero"))), // a block before every change
  ];
  for (const edit of edits) {
    view.dispatch(edit(view.state));
    check();
  }
  // Drawn as a review shown fresh draws it.
  const drawn = () => Array.from(view.dom.querySelectorAll("[data-review],[data-review-text]"), (el) => el.outerHTML);
  const incremental = drawn();
  run(review.show(base));
  expect(drawn()).toEqual(incremental);
});

test("edits beside removed blocks match a fresh diff", () => {
  // edits beside removed and added blocks: the base's lead past them and the widening to a removed neighbour match a fresh diff
  const base = "<p>a</p><p>a long block, removed</p><p>b</p><p>c</p><p>d</p><p>another removed one</p><p>e</p>";
  const { view } = (current = setup(extension, docs.doc(docs.p("a"), docs.p("b"), docs.p("new"), docs.p("c"), docs.p("d"), docs.p("e"))));
  current.run(review.show(base));
  const at = (state: EditorState, index: number) => {
    let pos = 0;
    for (let i = 0; i < index; i++) pos += state.doc.child(i).nodeSize;
    return pos;
  };
  const edits: ((state: EditorState) => Transaction)[] = [
    (s) => s.tr.insertText("!", at(s, 1) + 1), // into "b", right after the removed "gone"
    (s) => s.tr.insertText("?", at(s, 3) + 2), // into "c", after the added "new"
    (s) => s.tr.delete(at(s, 2), at(s, 3)), // the added block taken away again
    (s) => s.tr.insertText("~", at(s, 3) + 1), // into "d", just before the removed "also gone"
    (s) => s.tr.insert(at(s, 1), s.schema.nodes.paragraph!.create(null, s.schema.text("a long block, removed"))), // the removed block typed back
    (s) => s.tr.insertText("$", s.doc.content.size - 1), // into "e", after both
  ];
  for (const edit of edits) {
    view.dispatch(edit(view.state));
    expect(reviewed(view.state)).toEqual(fresh(view.state));
  }
});

test("whole-document replacement keeps the review", () => {
  // a binding that replaces the whole document (y-prosemirror) keeps the review: only what changed is diffed, and the rest maps
  const base = "<p>one</p><p>two</p><p>three</p>";
  const { view, run } = (current = setup(extension, docs.doc(docs.p("one!"), docs.p("two"), docs.p("three"))));
  run(review.show(base));
  const decorations = () => (view.someProp("decorations", (f) => f.call(view, view.state)) as DecorationSet | undefined)?.find() ?? [];
  const before = decorations().map((d) => d.from);
  // Another peer types at the end of "three"; the whole document comes in rebuilt.
  const next = view.state.apply(view.state.tr.insertText("?", view.state.doc.content.size - 1)).doc;
  view.dispatch(view.state.tr.replaceWith(0, view.state.doc.content.size, rebuilt(next).content));
  expect(reviewed(view.state)).toEqual(fresh(view.state));
  expect(reviewed(view.state)).toEqual(["changed:0:0 0-6", "changed:2:2 11-19"]);
  // The first block's decorations stayed where they were, rather than collapsing to the document's ends.
  expect(
    decorations()
      .filter((d) => d.from < 6)
      .map((d) => d.from),
  ).toEqual(before.filter((from) => from < 6));
});

test("typing in a long review diffs only typed blocks", () => {
  const blocks = (n: number, edit = -1) =>
    Array.from({ length: n }, (_, i) => `<p>Block ${i} of a long document${i % 50 === edit ? " edited" : ""}</p>`).join("");
  const reviewing = union(extension, suggestions());
  let state = createState(reviewing, { content: blocks(10000, 7) });
  review.show(blocks(10000))(state, (tr) => (state = state.apply(tr)));
  expect(review.changesOf(state)).toHaveLength(200);
  const at = state.doc.child(0).nodeSize - 1;
  // A diff compares blocks with `eq`: count the comparisons.
  const read = vi.spyOn(Object.getPrototypeOf(state.doc), "eq");
  for (let i = 0; i < 50; i++) {
    state = state.apply(state.tr.insertText("x", at + i));
    // What useReview reads for each state.
    review.changesOf(state);
    review.currentChangeOf(state);
  }
  const reads = read.mock.calls.length;
  read.mockRestore();
  expect(review.changesOf(state)).toHaveLength(201);
  // A few blocks a key, never the 10,000.
  expect(reads / 50).toBeLessThan(10);
});

test("a new base and a chosen change apply in order", () => {
  // every effect in a transaction is read, in order: a new base, then a change chosen in it
  const { view } = (current = setup(extension, docs.doc(docs.p("One!"), docs.p("Two!"))));
  const ids = () => review.changesOf(view.state).map((c) => c.id);
  Command.sequence(review.show("<p>One</p><p>Two</p>"), review.previous)(view.state, view.dispatch);
  expect(ids()).toEqual(["changed:0:0", "changed:1:1"]);
  expect(review.currentChangeOf(view.state)?.id).toBe("changed:1:1");
});

test("two editors from one extension each keep their own review", () => {
  const a = setup(extension, docs.doc(docs.p("One"), docs.p("Two")));
  const b = setup(extension, docs.doc(docs.p("One"), docs.p("Two")));
  review.show("<p>One</p>")(a.view.state, a.view.dispatch);
  expect(review.changesOf(a.view.state).length).toBe(1);
  expect(review.changesOf(b.view.state)).toEqual([]);
  review.next(a.view.state, a.view.dispatch);
  expect(review.next(b.view.state)).toBe(false);
  a.view.destroy();
  b.view.destroy();
});

test("removed-block widgets show their own block", () => {
  // after accepting a removed block, each removed block's widget shows its own block, not the one its index named before
  const { view, run } = (current = setup(extension, docs.doc(docs.p("Keep"))));
  run(review.show("<p>Keep</p><p>AAA</p><p>BBB</p><p>CCC</p>"));
  const removed = () => Array.from(view.dom.querySelectorAll('[data-review="deleted"]'), (el) => `${el.getAttribute("data-review-id")} ${el.textContent}`);
  expect(removed()).toEqual(["deleted:1 AAA", "deleted:2 BBB", "deleted:3 CCC"]);
  run(review.accept("deleted:1"));
  expect(removed()).toEqual(["deleted:1 BBB", "deleted:2 CCC"]);
});

test("reject all's dry run matches its run", () => {
  // rejecting every change answers a dry run as it runs, when rejecting the suggestions leaves the review nothing to reject
  current = setup(union(basicSetup(), review(), suggestions({ generateId: () => "s1" })), docs.doc(docs.p("Keep it")));
  const { run, view } = current;
  run(review.show("<p>Keep it</p>"));
  run(suggestions.propose((state, dispatch) => (dispatch?.(state.tr.insertText("X", 8)), true)));
  expect(review.changesOf(view.state).map((c) => c.source)).toEqual(["diff", "suggestion"]);
  expect(review.rejectAll(view.state)).toBe(true);
  expect(review.rejectAll(view.state, view.dispatch)).toBe(true);
  expect(view.state.doc.textContent).toBe("Keep it");
  expect(review.changesOf(view.state)).toEqual([]);
});

test("Previous steps past a suggestion into reviewed blocks", () => {
  // Previous steps past a suggestion where a reviewed block starts, through every change
  current = setup(union(basicSetup(), review(), suggestions({ generateId: () => "s1" })), docs.doc(docs.p("One"), docs.p("Two!"), docs.p("Three!")));
  const { run, view } = current;
  run(review.show("<p>One</p><p>Two</p><p>Three</p>"));
  run(suggestions.propose((s, d) => (d?.(s.tr.insertText("X", 6)), true)));
  const seen: (string | undefined)[] = [];
  for (let i = 0; i < 6; i++) {
    run(review.previous);
    seen.push(review.currentChangeOf(view.state)?.id);
  }
  expect(seen).toEqual(["changed:2:2", "s1", "inserted:1", "deleted:1", "changed:2:2", "s1"]);
});

test("rejecting all when every block is new restores base", () => {
  current = setup(extension, docs.doc(docs.p("new words")));
  current.run(review.show("<p>old text</p>"));
  current.run(review.rejectAll);
  expect(current.doc()).toBe('doc(paragraph("old text"))');
  current.run(undo);
  expect(current.doc()).toBe('doc(paragraph("new words"))');
});

test("accepting a reviewed block undoes and redoes", () => {
  current = setup(extension, docs.doc(docs.p("Hello brave world"), docs.p("Other words")));
  const { run, view } = current;
  run(review.show("<p>Hello world</p><p>Other words</p>"));
  view.dispatch(view.state.tr.insertText(" too", 31));
  const ids = () => review.changesOf(view.state).map((c) => c.id);
  expect(ids()).toEqual(["changed:0:0", "changed:1:1"]);
  run(review.accept("changed:0:0"));
  expect(ids()).toEqual(["changed:1:1"]);
  run(undo);
  expect(ids()).toEqual(["changed:0:0", "changed:1:1"]);
  expect(current.doc()).toBe('doc(paragraph("Hello brave world"), paragraph("Other words too"))');
  run(redo);
  expect(ids()).toEqual(["changed:1:1"]);
  run(undo);
  run(review.acceptAll);
  expect(ids()).toEqual([]);
  run(undo);
  expect(ids()).toEqual(["changed:0:0", "changed:1:1"]);
});

test("accepting the base's only removed block stays valid", () => {
  // accepting a removed block that is the base's only block leaves the base an empty paragraph, not an invalid document, and undo puts it back
  current = setup(union(extension, mode({ mode: "edit" })), docs.doc(docs.p("Brand new text")));
  const { run } = current;
  run(review.show("<p>Old words</p>"));
  expect(review.changesOf(current.view.state).map((c) => c.id)).toEqual(["deleted:0", "inserted:0"]);
  expect(run(review.accept("deleted:0"))).toBe(true);
  expect(reviewBaseOf(current.view.state)!.toString()).toBe("doc(paragraph)");
  // An empty block and the new one pair as a changed block.
  expect(review.changesOf(current.view.state).map((c) => c.id)).toEqual(["changed:0:0"]);
  run(undo);
  expect(reviewBaseOf(current.view.state)!.toString()).toBe('doc(paragraph("Old words"))');
});

test("accepts and rejects in any order converge and undo", () => {
  // accepting and rejecting in every order on small documents never throws, ends with the base and the document the same, and undoes back to the start
  const blocks = ["<p>one</p>", "<p>two words</p>", "<h2>Head</h2>", "<p></p>", "<ul><li><p>item</p></li></ul>", "<p>one more</p>"];
  let seed = 7;
  // The high bits: an LCG's low bits repeat with a short period.
  const random = (n: number) => {
    seed = (seed * 1103515245 + 12345) % 2 ** 31;
    return Math.floor((seed / 2 ** 31) * n);
  };
  const some = () => Array.from({ length: 1 + random(3) }, () => blocks[random(blocks.length)]).join("");
  for (let round = 0; round < 400; round++) {
    const [now, before] = [some(), some()];
    current = setup(union(extension, mode({ mode: "edit" })), now);
    const { run, view } = current;
    const start = view.state.doc;
    run(review.show(before));
    const base = reviewBaseOf(view.state)!;
    const where = `${before} -> ${now}, round ${round}`;
    for (let left = review.changesOf(view.state); left.length; left = review.changesOf(view.state)) {
      const id = left[random(left.length)]!.id;
      expect(run((random(2) ? review.accept : review.reject)(id)), where).toBe(true);
    }
    expect(reviewBaseOf(view.state)!.eq(view.state.doc), where).toBe(true);
    while (run(undo));
    expect(view.state.doc.eq(start), where).toBe(true);
    expect(reviewBaseOf(view.state)!.eq(base), where).toBe(true);
    current.destroy();
    current = undefined;
  }
});

test("with collab, accepting during peer typing stays in sync", () => {
  // with prosemirror-collab, accepting the base's only removed block while a peer types keeps both peers the same
  const {
    peers: [a, b],
    sync,
  } = collabPeers(({ doc, p }) => doc(p("Brand new text")), { a: union(extension, mode({ mode: "edit" })), b: extension });
  const on = (command: Command) =>
    a!.edit((state) => {
      let made: Transaction | undefined;
      if (!command(state, (tr) => void (made = tr))) throw new Error("The command failed");
      return made!;
    });
  on(review.show("<p>Old words</p>"));
  on(review.accept("deleted:0"));
  b!.edit((s) => s.tr.insertText("!", s.doc.content.size - 1));
  sync();
  expect(a!.state.doc.toJSON()).toEqual(b!.state.doc.toJSON());
  expect(review.changesOf(a!.state).map((c) => c.id)).toEqual(["changed:0:0"]);
});

// prosemirror-transform inverts an AddMarkStep over text that had the same mark type with other
// attributes into a step whose map is empty; the review reads where it wrote all the same.
test("undoing a link over a link shows no change", () => {
  current = setup(union(basicSetup(), review(), mode({ mode: "edit" })), ({ a, doc, p }) => doc(p(a({ href: "https://a.example" }, "ab"), "c")));
  const { view, run } = current;
  run(review.show('<p><a href="https://a.example">ab</a>c</p>'));
  view.dispatch(view.state.tr.addMark(1, 4, view.state.schema.marks.link!.create({ href: "https://b.example" })));
  expect(review.changesOf(view.state)).toHaveLength(1);
  run(undo);
  expect(review.changesOf(view.state)).toEqual([]);
});
