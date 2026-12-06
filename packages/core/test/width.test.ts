// @vitest-environment jsdom
import { EditorView } from "prosemirror-view";
import { expect, test } from "vitest";
import { createState, defineBlockWidth, defineNodes, defineNodeView, getHTML, setBlockWidth, union } from "../src";

const nodes = defineNodes({
  doc: { content: "block+" },
  paragraph: { group: "block", content: "text*", toDOM: () => ["p", 0], parseDOM: [{ tag: "p" }] },
  box: { group: "block", content: "paragraph+", toDOM: () => ["section", 0], parseDOM: [{ tag: "section" }] },
  text: {},
});

test("a block's width is its layout attribute, in and out of HTML, and data-layout on its element even when a view draws it", () => {
  const extension = union(
    nodes,
    defineBlockWidth({ type: "box", widths: ["wide"] }),
    defineNodeView("box", () => {
      const dom = document.createElement("div");
      return { dom, contentDOM: dom };
    }),
  );
  let state = createState(extension, { content: '<section data-layout="wide"><p>a</p></section><section data-layout="full"><p>b</p></section>' });
  // "full" isn't one of a box's widths: it stays in the column.
  expect(state.doc.child(0).attrs.layout).toBe("wide");
  expect(state.doc.child(1).attrs.layout).toBeNull();
  expect(getHTML(state.doc)).toContain('<section data-layout="wide">');

  const view = new EditorView(document.createElement("div"), { state, dispatchTransaction: (tr) => view.updateState((state = view.state.apply(tr))) });
  expect(view.dom.children[0]?.getAttribute("data-layout")).toBe("wide");
  const second = state.doc.child(0).nodeSize;
  expect(setBlockWidth(second, "full")(view.state, view.dispatch)).toBe(false);
  expect(setBlockWidth(0, null)(view.state, view.dispatch)).toBe(true);
  expect(view.dom.children[0]?.hasAttribute("data-layout")).toBe(false);
  // A block inside another isn't on the page's grid: no width for it.
  expect(setBlockWidth(1, "wide")(view.state, view.dispatch)).toBe(false);
  view.destroy();
});
