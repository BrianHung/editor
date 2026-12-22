import { TextSelection } from "prosemirror-state";
import { tagged } from "@editor-components/test-utils";
import { EditorView } from "prosemirror-view";
import { expect, test } from "vitest";
import { clearFormatting, createState, markSpecs, nodeSpecs, union } from "../src";
import { htmlOf } from "../src/serialize";

const extension = union(
  nodeSpecs.of({
    doc: { content: "block+" },
    text: { group: "inline" },
    paragraph: { content: "inline*", group: "block", parseDOM: [{ tag: "p" }], toDOM: () => ["p", 0] },
  }),
  markSpecs.of({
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

const { doc, p, strong, em, link } = tagged<"strong" | "em" | "link">(extension);

test("clearFormatting removes styles and keeps links", () => {
  // clearFormatting takes the styles off the selection and keeps its links; it needs a selection with some
  const start = doc(p("<a>", strong("bold ", em("both")), " ", link({ href: "/x" }, strong("link")), " plain<b>"));
  const view = new EditorView(document.createElement("div"), { state: createState(extension, { content: start }) });
  const { a: from = 0, b: to = 0 } = start.tag;
  const select = (from: number, to: number) => view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, from, to)));
  select(from, from);
  expect(clearFormatting(view.state)).toBe(false);
  select(from, to);
  expect(clearFormatting(view.state, view.dispatch)).toBe(true);
  expect(htmlOf(view.state.doc)).toBe('<p>bold both <a href="/x">link</a> plain</p>');
  // Nothing left to clear.
  expect(clearFormatting(view.state)).toBe(false);
  view.destroy();
});
