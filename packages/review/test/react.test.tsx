import { docOf } from "@editor-components/test-utils";
import { basicSetup } from "@editor-components/basic";
import { Editor, useEditorState, useEditorView } from "@editor-components/react";
import { act, cleanup, render } from "@testing-library/react";
import type { EditorView } from "prosemirror-view";
import { afterEach, beforeAll, expect, test } from "vitest";
import type { Command } from "@editor-components/core";
import { type Change, review } from "../src";
import { changeAnchor } from "../src/react";

afterEach(cleanup);
// jsdom has no layout; moving to a change scrolls it into view, which measures text.
beforeAll(() => {
  Range.prototype.getClientRects = () => [] as unknown as DOMRectList;
  Range.prototype.getBoundingClientRect = () => new DOMRect();
});

let view: EditorView;
let reviewer: { active: boolean; changes: readonly Change[]; current: Change | null };
function Probe() {
  view = useEditorView()!;
  reviewer = { active: useEditorState(review.isShown), changes: useEditorState(review.changesOf), current: useEditorState(review.currentChangeOf) };
  return null;
}
const run = (command: Command) => act(() => void command(view.state, view.dispatch, view));

test("review's readers step through changes, anchored to blocks", async () => {
  // the readers follow the commands through the changes, wrapping around, and changeAnchor places each against its block
  render(
    <Editor.Root extensions={[basicSetup(), review()]} defaultContent={docOf(basicSetup(), ({ doc, p }) => doc(p("One"), p("Two!"), p("Three"), p("Four")))}>
      <Editor.Content />
      <Probe />
    </Editor.Root>,
  );
  await act(async () => {});
  expect(reviewer.active).toBe(false);
  act(() => void review.show("<p>One</p><p>Two</p><p>Three</p>")(view.state, view.dispatch));
  expect(reviewer.changes.map((c) => c.kind)).toEqual(["replace", "insert"]);

  run(review.next);
  expect(reviewer.current?.kind).toBe("replace");
  run(review.next);
  expect(reviewer.current?.kind).toBe("insert");
  run(review.next);
  expect(reviewer.current?.kind).toBe("replace");
  run(review.previous);
  expect(reviewer.current?.kind).toBe("insert");

  expect(changeAnchor(view, reviewer.current!).contextElement).toBe(view.dom);
  run(review.accept(reviewer.current!.id));
  expect(reviewer.changes.map((c) => c.kind)).toEqual(["replace"]);
});
