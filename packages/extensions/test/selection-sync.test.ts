import { setup, tagged } from "@editor-components/test-utils";
import { afterEach, expect, test } from "vitest";
import { basicSetup } from "@editor-components/basic";

let current: ReturnType<typeof setup> | undefined;
const extension = basicSetup();
const { doc: page, p } = tagged(extension);
// jsdom's ranges have no rects; scrolling the cursor into view after a key asks for them.
Range.prototype.getClientRects = () => document.createElement("div").getClientRects();
Range.prototype.getBoundingClientRect = () => new DOMRect();
afterEach(() => current?.destroy());

/**
 * Put the browser's cursor in `node` at `offset`, as a click does: the view hears of it on the
 * `selectionchange` that follows, a task later, so a key pressed in between comes first.
 */
function click(node: Node, offset: number) {
  document.getSelection()?.collapse(node, offset);
}

const key = (target: HTMLElement, key: string) => target.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));

test("a key right after a click acts at the clicked spot", () => {
  // a key pressed the moment after a click acts where the click put the cursor, as prosemirror-view flushes it on keydown
  current = setup(extension, page(p("one<a>"), p("two")));
  const { view, doc } = current;
  view.focus();
  const two = view.dom.querySelectorAll("p")[1]?.firstChild;
  if (!two) throw new Error("no text");
  click(two, 1); // after "t"
  key(view.dom, "Enter");
  expect(doc()).toBe('doc(paragraph("one"), paragraph("t"), paragraph("wo"))');
});

test("beforeinput right after a click acts there too", () => {
  current = setup(extension, page(p("one<a>"), p("two")));
  const { view } = current;
  view.focus();
  const two = view.dom.querySelectorAll("p")[1]?.firstChild;
  if (!two) throw new Error("no text");
  click(two, 1);
  view.dom.dispatchEvent(new InputEvent("beforeinput", { inputType: "insertText", data: "x", bubbles: true, cancelable: true }));
  expect(view.state.selection.from).toBe(7);
});
