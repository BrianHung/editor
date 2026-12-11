import { blockTypeOf, blockTypesOf } from "@editor-components/core";
import { setup } from "@editor-components/test-utils";
import { afterEach, describe, expect, test } from "vitest";
import { defineBasicExtension } from "@editor-components/basic";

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
