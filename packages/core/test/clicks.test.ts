import { stateOf } from "@editor-components/test-utils";
// @vitest-environment jsdom
import { Plugin } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import { afterEach, expect, test } from "vitest";
import { nodeSpecs, plugin, union } from "../src";

const extension = union(
  nodeSpecs.of({ doc: { content: "paragraph+" }, paragraph: { content: "text*", toDOM: () => ["p", 0] }, text: {} }),
  // jsdom has no layout to scroll by.
  plugin.of(new Plugin({ props: { handleScrollToSelection: () => true } })),
);

const press = (view: EditorView, detail: number) => {
  for (const type of ["mousedown", "mouseup"]) view.dom.dispatchEvent(new MouseEvent(type, { bubbles: true, button: 0, detail, clientX: 10, clientY: 10 }));
};

const rects = Range.prototype.getClientRects;
afterEach(() => {
  Range.prototype.getClientRects = rects;
});

test("a fresh first click after a double click is single", () => {
  // a press the browser counts as a first click is a single click, though it follows a double click on the same spot
  // jsdom has no layout: a press lands in "word", and a selection has no boxes.
  Range.prototype.getClientRects = () => [] as unknown as DOMRectList;
  const view = new EditorView(document.body.appendChild(document.createElement("div")), {
    state: stateOf(extension, ({ doc, p }) => doc(p("one word here"))),
  });
  view.posAtCoords = () => ({ pos: 7, inside: 0, affinity: 0 });

  press(view, 1);
  press(view, 2);
  expect(view.state.doc.textBetween(view.state.selection.from, view.state.selection.to)).toBe("word");
  // A click elsewhere (a toolbar's button) came between, so the browser starts its count again.
  press(view, 1);
  expect([view.state.selection.from, view.state.selection.to]).toEqual([7, 7]);
  view.destroy();
});
