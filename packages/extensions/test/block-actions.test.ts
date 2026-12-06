import { union } from "@editor-components/core";
import { NodeSelection } from "prosemirror-state";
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
  highlightOf,
  selectBlock,
  setTextAlign,
  setTextColor,
  textColorOf,
} from "../src";
import { setup } from "@editor-components/test-utils";

let current: ReturnType<typeof setup> | undefined;
const page = (content?: string) => (current = setup(defineBasicExtension(), content));
afterEach(() => current?.destroy());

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
  test("color and highlight the selection by name, and read them back", () => {
    const { view, run, select, press } = page("<p>hello</p>");
    select(1, 6);
    run(setTextColor("red"));
    press("Mod-Shift-h");
    expect(textColorOf(view.state)).toBe("red");
    expect(highlightOf(view.state)).toBe("yellow");
    expect(view.dom.querySelector('[data-text-color="red"] mark[data-color="yellow"]')?.textContent).toBe("hello");
    run(setTextColor(null));
    press("Mod-Shift-h");
    expect(textColorOf(view.state)).toBeNull();
    expect(highlightOf(view.state)).toBeNull();
  });

  test("a mixed selection has no one color", () => {
    const { view, run, select } = page("<p>hello</p>");
    select(1, 3);
    run(setTextColor("blue"));
    select(1, 6);
    expect(textColorOf(view.state)).toBeNull();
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
