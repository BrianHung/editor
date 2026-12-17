import { union } from "@editor-components/core";
import { basicSetup } from "@editor-components/basic";
import { Editor, useEditorView } from "@editor-components/react";
import { act, cleanup, render } from "@testing-library/react";
import type { EditorView } from "prosemirror-view";
import { afterEach, beforeAll, expect, test } from "vitest";
import { review, showReview } from "../src";
import { type UseReview, useReview } from "../src/react";

afterEach(cleanup);
// jsdom has no layout; moving to a change scrolls it into view, which measures text.
beforeAll(() => {
  Range.prototype.getClientRects = () => [] as unknown as DOMRectList;
  Range.prototype.getBoundingClientRect = () => new DOMRect();
});

let view: EditorView;
let reviewState: UseReview;
function Probe() {
  view = useEditorView()!;
  reviewState = useReview();
  return null;
}

test("useReview steps through the changes, wrapping around, and anchors each to its block", async () => {
  render(
    <Editor.Root extension={union(basicSetup(), review())} defaultContent="<p>One</p><p>Two!</p><p>Three</p><p>Four</p>">
      <Editor.Content />
      <Probe />
    </Editor.Root>,
  );
  await act(async () => {});
  expect(reviewState.active).toBe(false);
  act(() => void showReview("<p>One</p><p>Two</p><p>Three</p>")(view.state, view.dispatch));
  expect(reviewState.changes.map((c) => c.kind)).toEqual(["replace", "insert"]);

  act(() => reviewState.next());
  expect(reviewState.current?.kind).toBe("replace");
  act(() => reviewState.next());
  expect(reviewState.current?.kind).toBe("insert");
  act(() => reviewState.next());
  expect(reviewState.current?.kind).toBe("replace");
  act(() => reviewState.previous());
  expect(reviewState.current?.kind).toBe("insert");

  const anchor = reviewState.current!.anchor!;
  expect(anchor.contextElement).toBe(view.dom);
  act(() => reviewState.accept(reviewState.current!.id));
  expect(reviewState.changes.map((c) => c.kind)).toEqual(["replace"]);
});
