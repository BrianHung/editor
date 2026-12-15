import { defineBasicExtension } from "@editor-components/basic";
import { defineMode, undo, union } from "@editor-components/core";
import { setup } from "@editor-components/test-utils";
import { EditorState } from "prosemirror-state";
import { afterEach, expect, test } from "vitest";
import { changesOf, defineReview, defineSuggestions, showReview } from "../src";

let current: ReturnType<typeof setup> | undefined;
afterEach(() => current?.destroy());

const listed = (state: EditorState) => changesOf(state).map((c) => [c.id, c.from, c.to]);
/** The same document read from scratch, by a state that keeps no record of the edits. */
const fresh = (state: EditorState) => EditorState.create({ doc: state.doc, plugins: state.plugins });

// prosemirror-transform 1.12 inverts an AddMarkStep over text that had the same mark type with
// other attributes into a `MarkSetStep` (not exported). Its step map is empty, and core's
// `changedRanges` (core/src/changes.ts:109-116) only reads AddMarkStep and RemoveMarkStep, so it
// reports no range for it. Every consumer that re-reads only where `changedRanges` says keeps its
// old view of the document after such an undo.
test("after undoing a deletion that took in a struck character, the suggestions are those in the document", () => {
  let n = 0;
  current = setup(union(defineBasicExtension(), defineSuggestions({ generateId: () => `s${n++}` }), defineMode({ mode: "suggest" })), "<p>six</p>");
  const { view, run } = current;
  view.dispatch(view.state.tr.delete(2, 3));
  // "ix" selected and deleted: the struck "i" and "x" become one suggestion, s1.
  view.dispatch(view.state.tr.delete(2, 4));
  expect(listed(view.state)).toEqual([["s1", 2, 4]]);
  run(undo);
  expect(view.state.doc.toString()).toBe('doc(paragraph("s", deletion("i"), "x"))');
  // Actual: [["s1", 2, 4]], a suggestion no longer in the document; s0, which is, can't be accepted.
  expect(listed(view.state)).toEqual(listed(fresh(view.state)));
});

test("after undoing a link put over another link, the review shows no change", () => {
  current = setup(union(defineBasicExtension(), defineReview(), defineMode({ mode: "edit" })), '<p><a href="https://a.example">ab</a>c</p>');
  const { view, run } = current;
  run(showReview('<p><a href="https://a.example">ab</a>c</p>'));
  view.dispatch(view.state.tr.addMark(1, 4, view.state.schema.marks.link!.create({ href: "https://b.example" })));
  expect(changesOf(view.state)).toHaveLength(1);
  run(undo);
  // The document is the base again. Actual: the change is still listed.
  expect(changesOf(view.state)).toEqual([]);
});
