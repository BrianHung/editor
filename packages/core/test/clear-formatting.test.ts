import { TextSelection } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import { expect, test } from "vitest";
import { clearFormatting, createState, defineMarks, defineNodes, getHTML, union } from "../src";

const extension = union(
  defineNodes({
    doc: { content: "block+" },
    text: { group: "inline" },
    paragraph: { content: "inline*", group: "block", parseDOM: [{ tag: "p" }], toDOM: () => ["p", 0] },
  }),
  defineMarks({
    strong: { parseDOM: [{ tag: "strong" }], toDOM: () => ["strong", 0] },
    em: { parseDOM: [{ tag: "em" }], toDOM: () => ["em", 0] },
    link: {
      attrs: { href: {} },
      inclusive: false,
      parseDOM: [{ tag: "a[href]", getAttrs: (dom) => ({ href: dom.getAttribute("href") }) }],
      toDOM: (m) => ["a", { href: m.attrs.href }, 0],
    },
  }),
);

test("clearFormatting takes the styles off the selection and keeps its links; it needs a selection with some", () => {
  const view = new EditorView(document.createElement("div"), {
    state: createState(extension, { content: '<p><strong>bold <em>both</em></strong> <a href="/x"><strong>link</strong></a> plain</p>' }),
  });
  const select = (from: number, to: number) => view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, from, to)));
  select(1, 1);
  expect(clearFormatting()(view.state)).toBe(false);
  select(1, view.state.doc.content.size - 1);
  expect(clearFormatting()(view.state, view.dispatch)).toBe(true);
  expect(getHTML(view.state.doc)).toBe('<p>bold both <a href="/x">link</a> plain</p>');
  // Nothing left to clear.
  expect(clearFormatting()(view.state)).toBe(false);
  view.destroy();
});
