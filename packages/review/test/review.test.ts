import { createState, defineNodeAttr, parseContent, union } from "@editor-components/core";
import { undo } from "@editor-components/extensions/history";
import { defineBasicExtension } from "@editor-components/extensions/basic";
import { collabPeers, setup } from "@editor-components/test-utils";
import { Decoration } from "prosemirror-view";
import { afterEach, expect, test, vi } from "vitest";
import {
  acceptChange,
  changesOf,
  currentChangeOf,
  defineReview,
  defineSuggestions,
  diffBlocks,
  proposeEdit,
  rejectChange,
  selectChange,
  showReview,
} from "../src";

const extension = union(defineBasicExtension(), defineReview());
const schema = createState(extension).schema;
const doc = (html: string, s = schema) => parseContent(s, html);

let current: ReturnType<typeof setup> | undefined;
afterEach(() => current?.destroy());

test("diffBlocks matches blocks by id where they have one and by content otherwise, with the words that changed", () => {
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
  const ids = createState(union(defineBasicExtension(), defineNodeAttr({ type: "*", attr: "id", default: null, toDOM: "data-id" }))).schema;
  const moved = diffBlocks(
    doc('<p data-id="a">One</p><p data-id="b">Two</p><p data-id="c">Three</p>', ids),
    doc('<p data-id="b">Two!</p><p data-id="c">Three</p><p data-id="a">One</p>', ids),
  );
  expect(moved.map((c) => c.id)).toEqual(["deleted:a", "changed:b", "inserted:a"]);
  // A block without an id (a divider, say) doesn't stop the rest matching by theirs.
  const withRule = doc('<p data-id="a">One</p><hr><p data-id="b">Two</p>', ids);
  expect(diffBlocks(withRule, doc('<p data-id="a">One!</p><hr><p data-id="b">Two</p>', ids)).map((c) => c.id)).toEqual(["changed:a"]);
});

test("the review is drawn in place: changed blocks and words marked, removed ones as read-only widgets", () => {
  current = setup(extension, "<p>Hello brave world</p><p>Added</p>");
  current.run(showReview("<p>Hello world</p><p>Removed</p>"));
  const dom = current.view.dom;
  expect(dom.querySelector('[data-review="changed"] [data-review-text="inserted"]')!.textContent).toBe("brave ");
  expect(dom.querySelector('[data-review="inserted"]')!.textContent).toBe("Added");
  const deleted = dom.querySelector('[data-review="deleted"]') as HTMLElement;
  expect(deleted.textContent).toBe("Removed");
  expect(deleted.contentEditable).toBe("false");
});

test("rejecting puts the old block back in one undoable step; accepting takes the change into the base", () => {
  current = setup(extension, "<p>Hello brave world</p><p>Added</p>");
  const { run, view } = current;
  run(showReview("<p>Hello world</p><p>Removed</p>"));
  const ids = () => changesOf(view.state).map((c) => c.id);
  expect(ids()).toEqual(["changed:0:0", "deleted:1", "inserted:1"]);

  run(rejectChange("changed:0:0"));
  expect(current.doc()).toBe('doc(paragraph("Hello world"), paragraph("Added"))');
  run(undo);
  expect(current.doc()).toBe('doc(paragraph("Hello brave world"), paragraph("Added"))');

  run(acceptChange("inserted:1"));
  expect(ids()).toEqual(["changed:0:0", "deleted:1"]);
  expect(current.doc()).toBe('doc(paragraph("Hello brave world"), paragraph("Added"))');

  run(rejectChange("all"));
  expect(current.doc()).toBe('doc(paragraph("Hello world"), paragraph("Removed"), paragraph("Added"))');
  expect(ids()).toEqual([]);
});

test("selectChange moves by id or direction; another peer's edit keeps the current change", () => {
  const { peers, sync } = collabPeers("<p>One</p><p>Two!</p><p>Three!</p>", { ada: extension, bob: extension });
  const [ada, bob] = peers as [(typeof peers)[0], (typeof peers)[0]];
  const run = (command: ReturnType<typeof selectChange>) => command(ada.state, (tr) => ada.edit(() => tr));
  run(showReview("<p>One</p><p>Two</p><p>Three</p>"));
  run(selectChange(-1));
  expect(currentChangeOf(ada.state)?.id).toBe("changed:2:2");
  run(selectChange(1));
  expect(currentChangeOf(ada.state)?.id).toBe("changed:1:1");
  bob.edit((state) => state.tr.insertText("Zero ", 1));
  sync();
  expect(currentChangeOf(ada.state)?.id).toBe("changed:1:1");
  expect(changesOf(ada.state).map((c) => c.id)).toEqual(["changed:0:0", "changed:1:1", "changed:2:2"]);
});

test("an edit while a review is open draws again only the change it touched, and the drawing matches one made fresh", () => {
  const { view } = (current = setup(extension, "<p>One fish</p><p>Two fish</p><p>Red fish</p><p>Blue fish</p>"));
  view.dispatch(view.state.tr.insertText("!", 9));
  showReview("<p>One fish</p><p>Two</p><p>Red fish</p><p>Blue fish</p><h2>Gone</h2>")(view.state, view.dispatch);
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
  showReview("<p>One fish</p><p>Two</p><p>Red fish</p><p>Blue fish</p><h2>Gone</h2>")(view.state, view.dispatch);
  expect(drawn()).toEqual(incremental);
});

test("one model: suggestions and a review's changes are listed, stepped through and accepted together", () => {
  current = setup(union(defineBasicExtension(), defineReview(), defineSuggestions({ generateId: () => "s1" })), "<p>One</p><p>Two!</p>");
  const { run, view } = current;
  run(showReview("<p>One</p><p>Two</p>"));
  run(proposeEdit((state, dispatch) => (dispatch?.(state.tr.insertText("?", 4)), true)));
  // The suggestion is in the first block, so the review shows that block changed too.
  expect(changesOf(view.state).map((c) => [c.id, c.kind, c.source])).toEqual([
    ["changed:0:0", "replace", "diff"],
    ["s1", "insert", "suggestion"],
    ["changed:1:1", "replace", "diff"],
  ]);
  run(selectChange("s1"));
  expect(currentChangeOf(view.state)?.id).toBe("s1");
  run(selectChange(1));
  expect(currentChangeOf(view.state)?.id).toBe("changed:1:1");
  run(acceptChange("all"));
  expect(changesOf(view.state)).toEqual([]);
  expect(view.state.doc.textContent).toBe("One?Two!");
});
