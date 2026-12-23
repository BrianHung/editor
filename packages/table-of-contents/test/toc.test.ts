import { stateOf } from "@editor-components/test-utils";
import { blockIds } from "@editor-components/block-ids";
import { createState, nodeSpecs, requestMeasure, undo, union } from "@editor-components/core";
import { htmlOf } from "@editor-components/core/serialize";
import { basicSetup } from "@editor-components/basic";
import { NodeSelection, TextSelection } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import { afterEach, expect, test, vi } from "vitest";
import type { EditorState } from "prosemirror-state";
import { tableOfContents } from "../src";

const extension = union(basicSetup(), blockIds(), tableOfContents());
const page = "<h1>Plan</h1><p>Intro</p><h2>Goals</h2><p>Grow</p><h3>Detail</h3><h2></h2><p>End</p>";

let view: EditorView | undefined;
afterEach(() => view?.destroy());

/** Each heading with its level, words and position. */
const outline = (state: EditorState) => tableOfContents.headingsOf(state).map((h) => [h.level, h.text, tableOfContents.headingPosOf(state, h)]);

/** The outline of a state made afresh from `state`'s document: what keeping it as edits come must equal. */
const fromScratch = (state: EditorState) => outline(createState(extension, { content: state.doc.toJSON() }));

test("lists non-empty headings with level, words and place", () => {
  const state = createState(extension, { content: page });
  expect(outline(state)).toEqual([
    [1, "Plan", 0],
    [2, "Goals", 13],
    [3, "Detail", 26],
  ]);
});

test("edits away from headings keep the same list", () => {
  // an edit away from the headings keeps the same list; an edit to one makes a new one
  // Ids come with the first edit.
  let state = createState(extension, { content: page });
  state = state.apply(state.tr.insertText("!", 8));
  const before = tableOfContents.headingsOf(state);
  expect(before.every((h) => typeof h.id === "string")).toBe(true);

  // Typing at the end of the last paragraph moves no heading, and selection changes don't either.
  const end = state.doc.content.size - 1;
  let next = state.apply(state.tr.setSelection(TextSelection.create(state.doc, end)));
  next = next.apply(next.tr.insertText("."));
  expect(tableOfContents.headingsOf(next)).toBe(before);

  const renamed = next.apply(next.tr.insertText("s", 20));
  expect(tableOfContents.headingsOf(renamed)).not.toBe(before);
  expect(tableOfContents.headingsOf(renamed)[1]).toMatchObject({ text: "Goalss", id: before[1]!.id });
  // The headings the edit didn't reach are the same objects.
  expect(tableOfContents.headingsOf(renamed)[0]).toBe(before[0]);
  expect(tableOfContents.headingsOf(renamed)[2]).toBe(before[2]);
});

test("typing above a heading keeps the list, position follows", () => {
  let state = createState(extension, { content: page });
  // Ids come with the first edit.
  state = state.apply(state.tr.insertText("!", 8));
  const before = tableOfContents.headingsOf(state);
  const goals = before[1]!;
  expect(tableOfContents.headingPosOf(state, goals)).toBe(14);
  state = state.apply(state.tr.insertText("more ", 8));
  expect(tableOfContents.headingsOf(state)).toBe(before);
  expect(tableOfContents.headingPosOf(state, goals)).toBe(19);
  expect(outline(state)).toEqual(fromScratch(state));
  // A heading no longer listed has no position.
  expect(tableOfContents.headingPosOf(state, { id: null, level: 2, text: "Goals" })).toBeNull();
});

test("the kept outline matches one read from scratch", () => {
  // kept as edits come, the outline is the one read from scratch: new, gone, joined, split, relevelled and remote
  let state = createState(extension, { content: page });
  const edits: ((s: EditorState) => EditorState)[] = [
    // A paragraph made a heading, and a heading made a paragraph.
    (s) => s.apply(s.tr.setBlockType(8, 8, s.schema.nodes.heading!, { level: 2 })),
    (s) => s.apply(s.tr.setBlockType(2, 2, s.schema.nodes.paragraph!)),
    // A level changed in place.
    (s) => s.apply(s.tr.setNodeAttribute(tableOfContents.headingPosOf(s, tableOfContents.headingsOf(s)[1]!)!, "level", 4)),
    // A heading deleted with the paragraph before it.
    (s) => s.apply(s.tr.delete(0, tableOfContents.headingPosOf(s, tableOfContents.headingsOf(s)[1]!)! + 3)),
    // Text typed into the empty heading, which then lists.
    (s) => {
      let empty = -1;
      s.doc.forEach((node, pos) => {
        if (node.type.name === "heading" && !node.content.size) empty = pos;
      });
      return s.apply(s.tr.insertText("Late", empty + 1));
    },
    // A heading split in two, and joined back.
    (s) => s.apply(s.tr.split(tableOfContents.headingPosOf(s, tableOfContents.headingsOf(s)[0]!)! + 2)),
    (s) => s.apply(s.tr.join(tableOfContents.headingPosOf(s, tableOfContents.headingsOf(s)[1]!)!)),
    // A remote edit as y-prosemirror sends it: one replace of the whole document, two headings apart.
    (s) => {
      const html = "<h1>Top</h1><p>Intro</p><h2>Goals, again</h2><p>Grow</p><h3>Detail</h3><h2>Last</h2><p>End</p>";
      const next = createState(extension, { content: html }).doc;
      return s.apply(s.tr.replaceWith(0, s.doc.content.size, next.content));
    },
  ];
  for (const edit of edits) {
    state = edit(state);
    expect(outline(state)).toEqual(fromScratch(state));
  }
});

test("typing in a long document reads only the blocks it touched", () => {
  const blocks: string[] = [];
  for (let i = 0; i < 4000; i++) blocks.push(i % 8 === 0 ? `<h${(i % 3) + 1}>Section ${i}</h${(i % 3) + 1}>` : `<p>Paragraph ${i} of the long page.</p>`);
  let state = createState(extension, { content: blocks.join("") });
  // The first paragraph, after the first heading ("Section 0", 11 long) and above every other.
  state = state.apply(state.tr.insertText("x", 13));
  const before = tableOfContents.headingsOf(state);
  expect(before).toHaveLength(500);
  const keys = 200;
  // Nodes walked in each new document, counted on that document alone; reading it all is 4,000 a key.
  let read = 0;
  for (let i = 1; i <= keys; i++) {
    const tr = state.tr.insertText("x", 13 + i);
    const walk = tr.doc.nodesBetween.bind(tr.doc);
    tr.doc.nodesBetween = (from, to, f, start) => walk(from, to, (...args) => (read++, f(...args)), start);
    state = state.apply(tr);
  }
  // Typing above all but one heading: the same list, every position after it moved.
  expect(tableOfContents.headingsOf(state)).toBe(before);
  expect(outline(state)).toEqual(fromScratch(state));
  // The paragraph typed in and its text, for each reader of the change: a handful, not the page.
  expect(read).toBeGreaterThan(0);
  expect(read / keys).toBeLessThan(10);
});

test("heading-group nodes with a level are headings", () => {
  // `heading`, or a node in the heading group with a level, is a heading, including one that holds blocks
  const toggle = nodeSpecs.of({
    folding_heading: {
      group: "block heading",
      content: "paragraph block*",
      attrs: { level: { default: 1 } },
      parseDOM: [{ tag: "section[data-level]", getAttrs: (dom) => ({ level: Number((dom as HTMLElement).dataset.level) }) }],
      toDOM: (node) => ["section", { "data-level": node.attrs.level }, 0],
    },
  });
  const state = createState(union(basicSetup(), toggle, tableOfContents()), {
    content: '<section data-level="2"><p>Folded</p><h3>Inside</h3></section>',
  });
  expect(tableOfContents.headingsOf(state).map((h) => [h.level, h.text])).toEqual([
    [2, "Folded"],
    [3, "Inside"],
  ]);
});

test("tableOfContents.scrollTo moves the cursor, marks the heading", () => {
  // tableOfContents.scrollTo puts the cursor in the heading, and the view scrolls it to the top and marks it until the next selection
  const place = document.body.appendChild(document.createElement("div"));
  view = new EditorView(place, { state: createState(extension, { content: page }) });
  const scroll = vi.fn();
  window.scrollBy = scroll as typeof window.scrollBy;

  view.focus();
  expect(tableOfContents.scrollTo(tableOfContents.headingsOf(view.state)[1]!)(view.state, view.dispatch)).toBe(true);
  expect(view.state.selection.from).toBe(14);
  requestMeasure.flush(view);
  expect(scroll).toHaveBeenCalledWith({ top: expect.any(Number), behavior: "auto" });
  expect(view.dom.querySelector("[data-toc-target]")?.textContent).toBe("Goals");

  view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 2)));
  expect(view.dom.querySelector("[data-toc-target]")).toBeNull();
  expect(tableOfContents.scrollTo("missing")(view.state)).toBe(false);
});

test("inserting replaces an empty line and keeps its color", () => {
  // inserting takes the empty line's place or goes after a selected block, leaves the cursor on the next line, and keeps its color through HTML
  let state = stateOf(extension, ({ doc, h1, p }) => doc(h1("Plan"), p()));
  state = state.apply(state.tr.setSelection(TextSelection.create(state.doc, 7)));
  tableOfContents.insert(state, (tr) => (state = state.apply(tr)));
  tableOfContents.setColor("blue", 6)(state, (tr) => (state = state.apply(tr)));
  expect(state.doc.toString()).toBe('doc(heading("Plan"), table_of_contents, paragraph)');
  expect(state.selection.$from.parent.type.name).toBe("paragraph");

  const html = htmlOf(state.doc);
  expect(html).toContain('<nav data-node="table_of_contents" data-color="blue" style="color: var(--editor-color-blue);"></nav>');
  expect(createState(extension, { content: html }).doc.child(1).attrs.color).toBe("blue");

  // Selected, it takes a color without a position; a block selected whole puts the next one after it.
  state = state.apply(state.tr.setSelection(NodeSelection.create(state.doc, 6)));
  tableOfContents.setColor("red")(state, (tr) => (state = state.apply(tr)));
  expect(state.doc.child(1).attrs.color).toBe("red");
  // The color it has already: nothing to do.
  expect(tableOfContents.setColor("red")(state, () => expect.unreachable())).toBe(false);
  // A position past the document's end: none there to color.
  expect(tableOfContents.setColor("red", 99)(state)).toBe(false);
  tableOfContents.insert(state, (tr) => (state = state.apply(tr)));
  expect(state.doc.toString()).toBe('doc(heading("Plan"), table_of_contents, table_of_contents, paragraph)');
});

test("in an empty list item, it goes after the item's line", () => {
  // in an empty list item, it goes in the item after its line, which can't give way, first item or later
  for (const [content, at, after] of [
    ["<ul><li><p>a</p></li><li><p></p></li></ul>", 8, 'doc(bullet_list(list_item(paragraph("a")), list_item(paragraph, table_of_contents, paragraph)))'],
    [
      "<p>x</p><ul><li><p></p></li><li><p>b</p></li></ul>",
      6,
      'doc(paragraph("x"), bullet_list(list_item(paragraph, table_of_contents, paragraph), list_item(paragraph("b"))))',
    ],
  ] as const) {
    let state = createState(extension, { content });
    state = state.apply(state.tr.setSelection(TextSelection.create(state.doc, at)));
    expect(tableOfContents.insert(state, (tr) => (state = state.apply(tr)))).toBe(true);
    expect(state.doc.toString()).toBe(after);
  }
});

test("inserting after a selected block stays in its container", () => {
  // a block selected whole in a quote or a list item gets the table of contents right after it, in the same container; undo takes it out
  for (const [content, at, after] of [
    ["<blockquote><hr><p>q</p></blockquote>", 1, 'doc(blockquote(horizontal_rule, table_of_contents, paragraph("q")))'],
    ["<ul><li><p>a</p><hr><p>b</p></li></ul>", 5, 'doc(bullet_list(list_item(paragraph("a"), horizontal_rule, table_of_contents, paragraph("b"))))'],
    ["<blockquote><p>q</p><hr></blockquote><p>z</p>", 4, 'doc(blockquote(paragraph("q"), horizontal_rule, table_of_contents, paragraph), paragraph("z"))'],
  ] as const) {
    const start = createState(extension, { content });
    let state = start.apply(start.tr.setSelection(NodeSelection.create(start.doc, at)));
    expect(tableOfContents.insert(state)).toBe(true);
    expect(tableOfContents.insert(state, (tr) => (state = state.apply(tr)))).toBe(true);
    expect(state.doc.toString()).toBe(after);
    undo(state, (tr) => (state = state.apply(tr)));
    // The same blocks; block ids came with the first edit.
    expect(state.doc.toString()).toBe(start.doc.toString());
  }
});
