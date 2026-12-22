// @vitest-environment jsdom
import { TextSelection } from "prosemirror-state";
import { Decoration, type DecorationSet, EditorView } from "prosemirror-view";
import { expect, test, vi } from "vitest";
import { createState, nodeSpecs, nodeViews, union } from "@editor-components/core";
import { htmlOf } from "@editor-components/core/serialize";
import { blockWidth } from "@editor-components/extensions/block-width";

const nodes = nodeSpecs.of({
  doc: { content: "block+" },
  paragraph: { group: "block", content: "text*", toDOM: () => ["p", 0], parseDOM: [{ tag: "p" }] },
  box: { group: "block", content: "paragraph+", toDOM: () => ["section", 0], parseDOM: [{ tag: "section" }] },
  text: {},
});

test("block width round-trips HTML as layout and data-layout", () => {
  // a block's width is its layout attribute, in and out of HTML, and data-layout on its element even when a view draws it
  const extension = union(
    nodes,
    blockWidth({ type: "box", widths: ["wide"] }),
    nodeViews.of({
      box: () => {
        const dom = document.createElement("div");
        return { dom, contentDOM: dom };
      },
    }),
  );
  let state = createState(extension, { content: '<section data-layout="wide"><p>a</p></section><section data-layout="full"><p>b</p></section>' });
  // "full" isn't one of a box's widths: it stays in the column.
  expect(state.doc.child(0).attrs.layout).toBe("wide");
  expect(state.doc.child(1).attrs.layout).toBeNull();
  expect(htmlOf(state.doc)).toContain('<section data-layout="wide">');

  const view = new EditorView(document.createElement("div"), { state, dispatchTransaction: (tr) => view.updateState((state = view.state.apply(tr))) });
  expect(view.dom.children[0]?.getAttribute("data-layout")).toBe("wide");
  const second = state.doc.child(0).nodeSize;
  expect(blockWidth.set("full", second)(view.state, view.dispatch)).toBe(false);
  expect(blockWidth.set(null, 0)(view.state, view.dispatch)).toBe(true);
  expect(view.dom.children[0]?.hasAttribute("data-layout")).toBe(false);
  // The width it has: nothing to do.
  expect(blockWidth.set(null, 0)(view.state, () => expect.unreachable())).toBe(false);
  // A block inside another isn't on the page's grid: no width for it.
  expect(blockWidth.set("wide", 1)(view.state, view.dispatch)).toBe(false);
  // Without a position, the block the cursor is in, at any depth in it.
  view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, second + 2)));
  expect(blockWidth.set("wide")(view.state, view.dispatch)).toBe(true);
  expect(view.state.doc.child(1).attrs.layout).toBe("wide");
  view.destroy();
});

test("an edit redecorates only the blocks it wrote", () => {
  // an edit decorates again only the blocks it wrote; the others' decorations are mapped
  let state = createState(union(nodes, blockWidth({ type: "box" })), {
    content: '<section data-layout="wide"><p>a</p></section><p>b</p><section data-layout="full"><p>c</p></section>',
  });
  const decorations = (s: typeof state) => s.plugins.map((p) => p.props.decorations?.call(p, s)).find((d) => d) as DecorationSet;
  const made = vi.spyOn(Decoration, "node");
  state = state.apply(state.tr.insertText("x", 6));
  // The paragraph between the two boxes: nothing decorated again.
  expect(made).not.toHaveBeenCalled();
  made.mockRestore();
  expect(
    decorations(state)
      .find()
      .map((d) => d.from),
  ).toEqual([0, state.doc.child(0).nodeSize + state.doc.child(1).nodeSize]);
  const last = state.doc.child(0).nodeSize + state.doc.child(1).nodeSize;
  expect(
    decorations(state)
      .find(last, last + 1)
      .map((d) => d.spec),
  ).toHaveLength(1);
  state = state.apply(state.tr.setNodeAttribute(last, "layout", null).insertText("y", last + 2));
  expect(
    decorations(state)
      .find()
      .map((d) => d.from),
  ).toEqual([0]);
  state = state.apply(state.tr.setNodeAttribute(last, "layout", "wide"));
  expect(
    decorations(state)
      .find()
      .map((d) => d.from),
  ).toEqual([0, last]);
});

test("whole-document replacement keeps every block's width", () => {
  // a binding that replaces the whole document on a remote keystroke (y-prosemirror) keeps every block's width
  let state = createState(union(nodes, blockWidth({ type: "box" })), {
    content: '<section data-layout="wide"><p>a</p></section><p>b</p><section data-layout="full"><p>c</p></section>',
  });
  const decorations = (s: typeof state) => s.plugins.map((p) => p.props.decorations?.call(p, s)).find((d) => d) as DecorationSet;
  // The other peer typed in the paragraph between the boxes; the binding writes the document it now has.
  const after = state.apply(state.tr.insertText("x", 6)).doc;
  state = state.apply(state.tr.replaceWith(0, state.doc.content.size, after.content));
  const last = state.doc.child(0).nodeSize + state.doc.child(1).nodeSize;
  expect(
    decorations(state)
      .find()
      .map((d) => [d.from, d.to]),
  ).toEqual([
    [0, state.doc.child(0).nodeSize],
    [last, last + state.doc.child(2).nodeSize],
  ]);
});
