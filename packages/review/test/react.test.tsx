import { union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/extensions/basic";
import { Editor, useEditorView } from "@editor-components/react";
import { act, cleanup, render } from "@testing-library/react";
import type { EditorView } from "prosemirror-view";
import { afterEach, beforeAll, expect, test } from "vitest";
import { defineReview, showReview } from "../src";
import { type UseReview, useReview } from "../src/react";

afterEach(cleanup);
// jsdom has no layout; moving to a change scrolls it into view, which measures text.
beforeAll(() => {
  Range.prototype.getClientRects = () => [] as unknown as DOMRectList;
  Range.prototype.getBoundingClientRect = () => new DOMRect();
});

let view: EditorView;
let review: UseReview;
function Probe() {
  view = useEditorView()!;
  review = useReview();
  return null;
}

test("useReview steps through the changes, wrapping around, and anchors each to its block", async () => {
  render(
    <Editor.Root extension={union(defineBasicExtension(), defineReview())} defaultContent="<p>One</p><p>Two!</p><p>Three</p><p>Four</p>">
      <Editor.Content />
      <Probe />
    </Editor.Root>,
  );
  await act(async () => {});
  expect(review.active).toBe(false);
  act(() => void showReview("<p>One</p><p>Two</p><p>Three</p>")(view.state, view.dispatch));
  expect(review.changes.map((c) => c.kind)).toEqual(["changed", "inserted"]);

  act(() => review.next());
  expect(review.current?.kind).toBe("changed");
  act(() => review.next());
  expect(review.current?.kind).toBe("inserted");
  act(() => review.next());
  expect(review.current?.kind).toBe("changed");
  act(() => review.previous());
  expect(review.current?.kind).toBe("inserted");

  const anchor = review.current!.anchor!;
  expect(anchor.contextElement).toBe(view.dom);
  act(() => review.accept(review.current!.id));
  expect(review.changes.map((c) => c.kind)).toEqual(["changed"]);
});
