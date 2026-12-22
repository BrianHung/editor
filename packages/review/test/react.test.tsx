import { docOf } from "@editor-components/test-utils";
import { union } from "@editor-components/core";
import { basicSetup } from "@editor-components/basic";
import { Editor, useEditorView } from "@editor-components/react";
import { act, cleanup, render } from "@testing-library/react";
import type { EditorView } from "prosemirror-view";
import { afterEach, beforeAll, expect, test } from "vitest";
import { review } from "../src";
import { type UseReview, useReview } from "../src/react";

afterEach(cleanup);
// jsdom has no layout; moving to a change scrolls it into view, which measures text.
beforeAll(() => {
  Range.prototype.getClientRects = () => [] as unknown as DOMRectList;
  Range.prototype.getBoundingClientRect = () => new DOMRect();
});

let view: EditorView;
let reviewer: UseReview;
function Probe() {
  view = useEditorView()!;
  reviewer = useReview();
  return null;
}

test("useReview steps through changes and anchors them", async () => {
  // useReview steps through the changes, wrapping around, and anchors each to its block
  render(
    <Editor.Root
      extension={union(basicSetup(), review())}
      defaultContent={docOf(basicSetup(), ({ doc, p }) => doc(p("One"), p("Two!"), p("Three"), p("Four")))}
    >
      <Editor.Content />
      <Probe />
    </Editor.Root>,
  );
  await act(async () => {});
  expect(reviewer.active).toBe(false);
  act(() => void review.show("<p>One</p><p>Two</p><p>Three</p>")(view.state, view.dispatch));
  expect(reviewer.changes.map((c) => c.kind)).toEqual(["replace", "insert"]);

  act(() => reviewer.next());
  expect(reviewer.current?.kind).toBe("replace");
  act(() => reviewer.next());
  expect(reviewer.current?.kind).toBe("insert");
  act(() => reviewer.next());
  expect(reviewer.current?.kind).toBe("replace");
  act(() => reviewer.previous());
  expect(reviewer.current?.kind).toBe("insert");

  const anchor = reviewer.current!.anchor!;
  expect(anchor.contextElement).toBe(view.dom);
  act(() => reviewer.accept(reviewer.current!.id));
  expect(reviewer.changes.map((c) => c.kind)).toEqual(["replace"]);
});
