import { defineBlockIds } from "@editor-components/block-ids";
import { createState, defineNodes, getHTML, union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/extensions";
import { NodeSelection, TextSelection } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import { afterEach, expect, test, vi } from "vitest";
import { defineTableOfContents, headings, insertTableOfContents, scrollToHeading, TARGET_ATTR, tocKey } from "../src";

const extension = union(defineBasicExtension(), defineBlockIds(), defineTableOfContents());
const page = "<h1>Plan</h1><p>Intro</p><h2>Goals</h2><p>Grow</p><h3>Detail</h3><h2></h2><p>End</p>";

let view: EditorView | undefined;
afterEach(() => view?.destroy());

test("lists the headings with their level, words and place, leaving out empty ones", () => {
  const state = createState(extension, { content: page });
  expect(headings(state).map(({ level, text, pos }) => [level, text, pos])).toEqual([
    [1, "Plan", 0],
    [2, "Goals", 13],
    [3, "Detail", 26],
  ]);
});

test("an edit away from the headings keeps the same list; an edit to one makes a new one", () => {
  // Ids come with the first edit.
  let state = createState(extension, { content: page });
  state = state.apply(state.tr.insertText("!", 8));
  const before = headings(state);
  expect(before.every((h) => typeof h.id === "string")).toBe(true);

  // Typing at the end of the last paragraph moves no heading, and selection changes don't either.
  const end = state.doc.content.size - 1;
  let next = state.apply(state.tr.setSelection(TextSelection.create(state.doc, end)));
  next = next.apply(next.tr.insertText("."));
  expect(headings(next)).toBe(before);

  const renamed = next.apply(next.tr.insertText("s", 20));
  expect(headings(renamed)).not.toBe(before);
  expect(headings(renamed)[1]).toMatchObject({ text: "Goalss", id: before[1]!.id });
});

test("any node with a level is a heading, including one that holds blocks", () => {
  const toggle = defineNodes({
    folding_heading: {
      group: "block",
      content: "paragraph block*",
      attrs: { level: { default: 1 } },
      parseDOM: [{ tag: "section[data-level]", getAttrs: (dom) => ({ level: Number((dom as HTMLElement).dataset.level) }) }],
      toDOM: (node) => ["section", { "data-level": node.attrs.level }, 0],
    },
  });
  const state = createState(union(defineBasicExtension(), toggle, defineTableOfContents()), {
    content: '<section data-level="2"><p>Folded</p><h3>Inside</h3></section>',
  });
  expect(headings(state).map((h) => [h.level, h.text])).toEqual([
    [2, "Folded"],
    [3, "Inside"],
  ]);
});

test("scrollToHeading puts the cursor in the heading, scrolls it to the top, and marks it until the next selection", () => {
  const place = document.body.appendChild(document.createElement("div"));
  view = new EditorView(place, { state: createState(extension, { content: page }) });
  const scroll = vi.fn();
  window.scrollBy = scroll as typeof window.scrollBy;

  expect(scrollToHeading(13)(view.state, view.dispatch, view)).toBe(true);
  expect(view.state.selection.from).toBe(14);
  expect(scroll).toHaveBeenCalledWith({ top: expect.any(Number), behavior: "auto" });
  expect(view.dom.querySelector(`[${TARGET_ATTR}]`)?.textContent).toBe("Goals");

  view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 2)));
  expect(tocKey.getState(view.state)).toBeNull();
  expect(scrollToHeading("missing")(view.state)).toBe(false);
});

test("inserting takes the empty line's place, leaves the cursor on the next line, and keeps through HTML", () => {
  let state = createState(extension, { content: "<h1>Plan</h1><p></p>" });
  state = state.apply(state.tr.setSelection(TextSelection.create(state.doc, 7)));
  insertTableOfContents({ color: "blue" })(state, (tr) => (state = state.apply(tr)));
  expect(state.doc.toString()).toBe('doc(heading("Plan"), table_of_contents, paragraph)');
  expect(state.selection.$from.parent.type.name).toBe("paragraph");

  const html = getHTML(state.doc);
  expect(html).toContain('<nav data-table-of-contents="" data-color="blue" style="color: var(--editor-color-blue);"></nav>');
  expect(createState(extension, { content: html }).doc.child(1).attrs.color).toBe("blue");
});

test("with a block selected whole, inserting puts the table of contents after it", () => {
  let state = createState(extension, { content: "<p>one</p><hr><p>two</p>" });
  state = state.apply(state.tr.setSelection(NodeSelection.create(state.doc, 5)));
  insertTableOfContents()(state, (tr) => (state = state.apply(tr)));
  expect(state.doc.toString()).toBe('doc(paragraph("one"), horizontal_rule, table_of_contents, paragraph("two"))');
});
