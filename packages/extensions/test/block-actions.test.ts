import { getHTML, union } from "@editor-components/core";
import { defineTable } from "@editor-components/table";
import { NodeSelection, TextSelection } from "prosemirror-state";
import { afterEach, describe, expect, test } from "vitest";
import {
  blockRangeAt,
  defineBasicExtension,
  defineDoc,
  defineParagraph,
  defineText,
  defineTextAlign,
  defineTrailingNode,
  deleteBlock,
  backgroundOf,
  colorOf,
  colorSerializer,
  defineColor,
  moveBlock,
  paletteCSS,
  selectBlock,
  setBackground,
  setBlockColor,
  setColor,
  setTextAlign,
} from "../src";
import { setup } from "@editor-components/test-utils";

let current: ReturnType<typeof setup> | undefined;
const page = (content?: string) => (current = setup(defineBasicExtension(), content));
afterEach(() => current?.destroy());

const para = (text: string) => ({ type: "paragraph", content: [{ type: "text", text }] });
/** Replace the document with these blocks, given as JSON. */
const load = (view: ReturnType<typeof setup>["view"], content: object[]) => {
  const doc = view.state.schema.nodeFromJSON({ type: "doc", content });
  const tr = view.state.tr.replaceWith(0, view.state.doc.content.size, doc.content);
  view.dispatch(tr.setSelection(TextSelection.atStart(tr.doc)));
};
/** The position just inside the first textblock whose text is `text`. */
const posOf = (view: ReturnType<typeof setup>["view"], text: string) => {
  let at = -1;
  view.state.doc.descendants((n, pos) => {
    if (at < 0 && n.isTextblock && n.textContent === text) at = pos + 1;
    return at < 0;
  });
  return at;
};

/** The text of each top-level block, in order. */
const blocks = (view: ReturnType<typeof setup>["view"]) => view.state.doc.content.content.map((b) => b.textContent);

describe("moving blocks from the keyboard", () => {
  test("⌘⇧↑ and ⌘⇧↓ move the block with the cursor, which stays where it was in the text", () => {
    const { view, press, select } = page("<p>one</p><p>two</p><p>three</p>");
    select(8); // "tw|o"
    expect(press("Mod-Shift-ArrowUp")).toBe(true);
    expect(blocks(view).slice(0, 3)).toEqual(["two", "one", "three"]);
    expect(view.state.selection.$from.parent.textContent).toBe("two");
    expect(view.state.selection.$from.parentOffset).toBe(2);
    press("Alt-Shift-ArrowDown");
    press("Alt-Shift-ArrowDown");
    expect(blocks(view).slice(0, 3)).toEqual(["one", "three", "two"]);
  });

  test("don't apply past the start or end of their container", () => {
    const { press, select } = page("<p>one</p><p>two</p>");
    select(2);
    expect(press("Mod-Shift-ArrowUp")).toBe(false);
  });

  test("a list item moves as a whole, within its list", () => {
    const { view, press, select } = page("<ul><li><p>a</p></li><li><p>b</p><ul><li><p>c</p></li></ul></li></ul>");
    select(8); // in "b"
    press("Mod-Shift-ArrowUp");
    expect(view.state.doc.firstChild!.toString()).toBe(
      'bullet_list(list_item(paragraph("b"), bullet_list(list_item(paragraph("c")))), list_item(paragraph("a")))',
    );
  });

  test("a selection across blocks moves them together", () => {
    const { view, press, select } = page("<p>one</p><p>two</p><p>three</p>");
    select(2, 8);
    press("Mod-Shift-ArrowDown");
    expect(blocks(view).slice(0, 3)).toEqual(["three", "one", "two"]);
  });

  test("table cells don't move or duplicate as blocks", () => {
    const { view, press, select } = (current = setup(
      union(defineBasicExtension(), defineTable()),
      "<table><tr><td>a</td><td>b</td></tr><tr><td>c</td><td>d</td></tr></table>",
    ));
    const before = view.state.doc.toString();
    select(posOf(view, "b"));
    press("Mod-Shift-ArrowUp");
    press("Mod-d");
    expect(view.state.doc.toString()).toBe(before);
  });

  test("a toggle heading's heading moves the whole toggle, and a list item's later block stays below its paragraph", () => {
    const { view, run, select } = page();
    load(view, [
      { type: "toggle_heading", content: [{ type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "t" }] }, para("b")] },
      {
        type: "bullet_list",
        content: [{ type: "list_item", content: [para("p"), { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "h" }] }] }],
      },
    ]);
    select(posOf(view, "t"));
    run(moveBlock(1));
    expect(view.state.doc.firstChild!.type.name).toBe("bullet_list");
    expect(run(selectBlock(posOf(view, "t") - 1))).toBe(true);
    run(moveBlock(-1));
    expect(view.state.doc.firstChild!.type.name).toBe("toggle_heading");
    select(posOf(view, "h"));
    expect(run(moveBlock(-1))).toBe(false);
    expect(view.state.doc.child(1).toString()).toBe('bullet_list(list_item(paragraph("p"), heading("h")))');
  });
});

describe("duplicating and deleting blocks", () => {
  test("⌘D copies the block below and moves the cursor into the copy, in one undo step", () => {
    const { view, press, select } = page("<h2>Title</h2><p>after</p>");
    select(3);
    press("Mod-d");
    expect(view.state.doc.child(1).type.name).toBe("heading");
    expect(view.state.selection.from).toBe(3 + 7);
    press("Mod-z");
    expect(blocks(view).slice(0, 2)).toEqual(["Title", "after"]);
  });

  test("deleteBlock removes the block and keeps a cursor", () => {
    const { view, run, select } = page("<p>one</p><p>two</p>");
    select(7);
    run(deleteBlock());
    expect(blocks(view)).toEqual(["one"]);
    expect(view.state.selection.empty).toBe(true);
  });

  test("selectBlock selects a list item from its paragraph's position", () => {
    const { view, run } = page("<ul><li><p>a</p></li><li><p>b</p></li></ul>");
    expect(blockRangeAt(view.state, 2)?.from).toBe(1);
    run(selectBlock(2));
    expect(view.state.selection).toBeInstanceOf(NodeSelection);
    expect((view.state.selection as NodeSelection).node.type.name).toBe("list_item");
  });
});

describe("a paragraph at the end", () => {
  test("follows a last block that isn't one", () => {
    current = setup(union(defineBasicExtension(), defineTrailingNode()), "<p>x</p>");
    const { view, type } = current;
    view.dispatch(view.state.tr.delete(0, view.state.doc.content.size));
    type("```");
    expect(view.state.doc.toString()).toBe("doc(code_block, paragraph)");
  });
});

describe("colors", () => {
  test("text color and background are set apart, by a palette's name or a CSS color, and read back", () => {
    const { view, run, select, press } = page("<p>hello</p>");
    select(1, 6);
    run(setColor("red"));
    press("Mod-Shift-h");
    expect([colorOf(view.state), backgroundOf(view.state)]).toEqual(["red", "yellow"]);
    const mark = view.dom.querySelector("mark");
    expect(mark?.dataset).toMatchObject({ color: "red", background: "yellow" });
    expect([mark?.style.color, mark?.style.backgroundColor]).toEqual(["var(--editor-color-red)", "var(--editor-background-yellow)"]);
    run(setBackground("#ffee00"));
    run(setColor(null));
    expect(view.dom.querySelector<HTMLElement>("[data-background]")?.style.cssText).toBe("background-color: rgb(255, 238, 0);");
    run(setBackground(null));
    expect(view.state.doc.rangeHasMark(1, 6, view.state.schema.marks.color!)).toBe(false);
  });

  test("a mixed selection has no one color", () => {
    const { view, run, select } = page("<p>hello</p>");
    select(1, 3);
    run(setColor("blue"));
    select(1, 6);
    expect(colorOf(view.state)).toBeNull();
  });

  test("HTML from earlier versions keeps its colors", () => {
    const { view } = page('<p><span data-text-color="red"><mark data-color="blue">a</mark></span><mark>b</mark></p>');
    const marks = (pos: number) =>
      view.state.doc
        .resolve(pos)
        .marks()
        .map((m) => m.attrs);
    expect(marks(2)).toEqual([{ color: "red", background: "blue" }]);
    expect(marks(3)).toEqual([{ color: null, background: "yellow" }]);
  });

  test("a palette is CSS for both schemes, and HTML for one", () => {
    const palette = { red: { color: "#e03e3e", background: { light: "#fdebec", dark: "#522e2a" } } };
    expect(paletteCSS(palette, ".app")).toBe(".app {\n  --editor-color-red: #e03e3e;\n  --editor-background-red: light-dark(#fdebec, #522e2a);\n}\n");
    const { view, run, select } = page("<p>hi</p>");
    select(1, 3);
    run(setBackground("red"));
    const html = getHTML(view.state.doc, { serializer: colorSerializer(view.state.schema, { palette, scheme: "dark" }) });
    expect(html).toContain('<mark data-background="red" style="background-color: rgb(82, 46, 42);">hi</mark>');
    expect(getHTML(view.state.doc)).toContain("var(--editor-background-red)");
  });

  test("blocks given colors keep them beside their other styles", () => {
    current = setup(union(defineDoc(), defineText(), defineParagraph(), defineTextAlign(), defineColor({ blocks: ["paragraph"] })), "<p>x</p>");
    current.run(setTextAlign("center"));
    current.run(setBlockColor({ background: "gray" }));
    const { style } = current.view.dom.querySelector("p")!;
    expect([style.textAlign, style.backgroundColor]).toEqual(["center", "var(--editor-background-gray)"]);
  });

  test("subscript and superscript replace each other", () => {
    const { view, select, press } = page("<p>x2</p>");
    select(2, 3);
    press("Mod-.");
    press("Mod-,");
    expect(view.state.doc.firstChild!.child(1).marks.map((m) => m.type.name)).toEqual(["subscript"]);
  });
});

describe("alignment", () => {
  test("aligns paragraphs and headings, and reads back from HTML", () => {
    current = setup(union(defineDoc(), defineText(), defineParagraph(), defineTextAlign()), '<p style="text-align: center">a</p>');
    const { view, run, press } = current;
    expect(view.state.doc.firstChild!.attrs.align).toBe("center");
    press("Mod-Shift-r");
    expect(view.dom.querySelector("p")!.style.textAlign).toBe("right");
    run(setTextAlign(null));
    expect(view.state.doc.firstChild!.attrs.align).toBeNull();
  });
});

describe("the selection while focus is elsewhere", () => {
  test("stays shaded after the text loses focus, and not while it has it", () => {
    const { view, select } = page("<p>hello</p>");
    select(1, 6);
    view.dom.dispatchEvent(new FocusEvent("focus"));
    expect(view.dom.querySelector("[data-inactive-selection]")).toBeNull();
    view.dom.dispatchEvent(new FocusEvent("blur"));
    expect(view.dom.querySelector("[data-inactive-selection]")?.textContent).toBe("hello");
  });
});
