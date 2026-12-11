import { type Content, createState, defineNodes, type Extension, union } from "@editor-components/core";
import { blockTypeOf, blockTypes, blockTypesOf } from "@editor-components/extensions/block-types";
import { EditorView } from "prosemirror-view";
import { setup } from "@editor-components/test-utils";
import { afterEach, describe, expect, test } from "vitest";
import { defineBasicExtension } from "@editor-components/basic";

const doc = () => defineNodes({ doc: { content: "block+" } });
const text = () => defineNodes({ text: { group: "inline" } });
const paragraph = () => defineNodes({ paragraph: { content: "inline*", group: "block", parseDOM: [{ tag: "p" }], toDOM: () => ["p", 0] } });
const heading = () =>
  defineNodes({
    heading: {
      attrs: { level: { default: 1 } },
      content: "inline*",
      group: "block",
      parseDOM: [1, 2, 3].map((level) => ({ tag: `h${level}`, attrs: { level } })),
      toDOM: (node) => [`h${node.attrs.level}`, 0],
    },
  });
const basics = () => union(doc(), text(), paragraph(), heading());

/** A plain ProseMirror view of the extension's state. */
const mount = (extension: Extension, content?: Content) => new EditorView(document.createElement("div"), { state: createState(extension, { content }) });

let current: ReturnType<typeof setup> | undefined;
afterEach(() => current?.destroy());

/** A basic page with `html`, the cursor in the text `at`. */
function page(html: string, at = "x", options: Parameters<typeof defineBasicExtension>[0] = {}) {
  current = setup(defineBasicExtension(options), html);
  const { view, select } = current;
  let found = -1;
  view.state.doc.descendants((node, pos) => {
    if (node.isText && node.text === at) found = pos;
  });
  if (found >= 0) select(found + 1);
  return current;
}

describe("blockTypes", () => {
  test("each extension adds its own kinds of block, so the list is what the editor has", () => {
    const { view } = page("<p>x</p>");
    const ids = blockTypesOf(view.state).map((type) => type.id);
    expect(ids).toEqual(expect.arrayContaining(["text", "heading-1", "heading-4", "bulleted-list", "to-do-list", "toggle-list", "quote", "code", "divider"]));
    expect(ids).not.toContain("heading-5");
    expect(ids).not.toContain("table");
  });

  test("a flat list's kinds have the same ids as nested lists'", () => {
    const { view } = page("<p>x</p>", "x", { lists: "flat" });
    const lists = blockTypesOf(view.state).filter((type) => type.group === "list");
    expect(lists.map((type) => [type.id, type.node, type.attrs])).toEqual([
      ["bulleted-list", "list", { kind: "bullet" }],
      ["numbered-list", "list", { kind: "ordered" }],
      ["to-do-list", "list", { kind: "task" }],
      ["toggle-list", "list", { kind: "toggle" }],
    ]);
  });

  test("every kind names the node it makes, and the attributes that tell it from others of that node", () => {
    const { view } = page("<p>x</p>");
    const types = blockTypesOf(view.state);
    for (const type of types) expect(type.node && view.state.schema.nodes[type.node]).toBeTruthy();
    expect(types.filter((type) => type.node === "heading").map((type) => type.attrs)).toEqual([{ level: 1 }, { level: 2 }, { level: 3 }, { level: 4 }]);
  });

  test("turnInto makes the block that kind, from any block", () => {
    const { view, run, doc } = page("<ul><li><p>x</p></li></ul>");
    const heading = blockTypesOf(view.state).find((type) => type.id === "heading-2");
    expect(heading?.turnInto && run(heading.turnInto)).toBe(true);
    expect(doc()).toBe('doc(heading("x"))');
  });
});

describe("blockTypeOf", () => {
  const kind = (html: string, options?: Parameters<typeof defineBasicExtension>[0]) => {
    const { view } = page(html, "x", options);
    return blockTypeOf(view.state)?.id;
  };

  test("a paragraph is text, a heading its level", () => {
    expect(kind("<p>x</p>")).toBe("text");
    expect(kind("<h2>x</h2>")).toBe("heading-2");
  });

  test("an item's line is its list, a toggle heading's heading the toggle heading", () => {
    expect(kind("<ul><li><p>x</p></li></ul>")).toBe("bulleted-list");
    expect(kind("<ol><li><p>a</p><ul><li><p>x</p></li></ul></li></ol>")).toBe("bulleted-list");
    expect(kind('<div data-node="toggle_heading"><h1>x</h1><p>b</p></div>')).toBe("toggle-heading-1");
    expect(kind("<p>x</p>", { lists: "flat" })).toBe("text");
  });

  test("a paragraph in a quote is the quote; a heading in one stays a heading", () => {
    expect(kind("<blockquote><p>x</p></blockquote>")).toBe("quote");
    expect(kind("<blockquote><h3>x</h3></blockquote>")).toBe("heading-3");
  });
});

describe("blockTypesOf", () => {
  test("reports Text for a schema with a paragraph that no extension gave a block type, first, and the same list each time", () => {
    const state = createState(union(basics(), blockTypes.of({ id: "heading-1", title: "Heading 1", group: "text", node: "heading", attrs: { level: 1 } })));
    const types = blockTypesOf(state);
    expect(types.map((type) => [type.id, type.node, type.attrs])).toEqual([
      ["text", "paragraph", undefined],
      ["heading-1", "heading", { level: 1 }],
    ]);
    expect(blockTypesOf(state)).toBe(types);
    const text = types[0];
    expect(text?.isActive?.(state)).toBe(true);
  });

  test("an extension's own paragraph type stands, and a schema without a paragraph gets none", () => {
    const own = { id: "text", title: "Body", group: "text", node: "paragraph", keys: "Mod-Alt-0" };
    expect(blockTypesOf(createState(union(basics(), blockTypes.of(own))))).toEqual([own]);
    const noParagraph = union(defineNodes({ doc: { content: "heading+" } }), text(), heading());
    expect(blockTypesOf(createState(noParagraph))).toEqual([]);
  });

  test("Text turns a heading back into a paragraph", () => {
    const view = mount(basics(), "<h1>x</h1>");
    const text = blockTypesOf(view.state).find((type) => type.id === "text");
    expect(text?.turnInto?.(view.state, view.dispatch, view)).toBe(true);
    expect(view.state.doc.toString()).toBe('doc(paragraph("x"))');
  });
});
