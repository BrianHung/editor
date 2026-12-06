import { union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/extensions";
import { setup } from "@editor-components/test-utils";
import { Selection, TextSelection } from "prosemirror-state";
import { afterEach, describe, expect, test } from "vitest";
import { BlockSelection, defineBlockSelection, isBlockSelection, keepBlockSelection } from "../src";
import { setHeading } from "@editor-components/extensions";

let current: ReturnType<typeof setup> | undefined;
const page = (content: string) => (current = setup(union(defineBasicExtension(), defineBlockSelection({ marquee: false })), content));
afterEach(() => current?.destroy());

const texts = (sel: Selection) => (isBlockSelection(sel) ? sel.blocks.map((b) => b.node.textContent) : null);
const blocks = (view: ReturnType<typeof setup>["view"]) => view.state.doc.content.content.map((b) => b.textContent);

describe("selecting blocks from the keyboard", () => {
  test("Escape selects the block with the cursor; Shift-↓ and Shift-↑ grow and shrink it from there", () => {
    const { view, press, select } = page("<p>one</p><p>two</p><p>three</p><p>four</p>");
    select(7); // in "two"
    expect(press("Escape")).toBe(true);
    expect(texts(view.state.selection)).toEqual(["two"]);
    press("Shift-ArrowDown");
    press("Shift-ArrowDown");
    expect(texts(view.state.selection)).toEqual(["two", "three", "four"]);
    press("Shift-ArrowUp");
    press("Shift-ArrowUp");
    press("Shift-ArrowUp");
    expect(texts(view.state.selection)).toEqual(["one", "two"]);
    press("ArrowDown");
    expect(texts(view.state.selection)).toEqual(["three"]);
    press("Enter");
    expect(view.state.selection).toBeInstanceOf(TextSelection);
    expect(view.state.selection.$from.parent.textContent).toBe("three");
  });

  test("⌘A selects the block's text, then every block", () => {
    const { view, press, select } = page("<p>one</p><p>two</p>");
    select(2);
    press("Mod-a");
    expect(view.state.selection).toBeInstanceOf(TextSelection);
    press("Mod-a");
    expect(texts(view.state.selection)).toEqual(["one", "two"]);
  });

  test("a list item is selected whole, grows among its siblings, then past the list", () => {
    const { view, press, select } = page("<ul><li><p>a</p></li><li><p>b</p></li></ul><p>c</p>");
    select(4); // in "a"
    press("Escape");
    expect(texts(view.state.selection)).toEqual(["a"]);
    press("Shift-ArrowDown");
    expect(texts(view.state.selection)).toEqual(["a", "b"]);
    press("Shift-ArrowDown");
    expect(texts(view.state.selection)).toEqual(["ab", "c"]);
  });
});

describe("acting on selected blocks", () => {
  test("Backspace deletes them, and typing replaces them", () => {
    const { view, press, run } = page("<p>one</p><p>two</p><p>three</p>");
    view.dispatch(view.state.tr.setSelection(BlockSelection.create(view.state.doc, 0, 5)));
    press("Backspace");
    expect(blocks(view)).toEqual(["three"]);
    run((state, dispatch) => {
      dispatch?.(state.tr.setSelection(BlockSelection.create(state.doc, 0)));
      return true;
    });
    view.dispatch(view.state.tr.insertText("x", view.state.selection.from, view.state.selection.to));
    expect(blocks(view)[0]).toBe("x");
  });

  test("⌘D duplicates them and ⌘⇧↓ moves them, keeping them selected", () => {
    const { view, press } = page("<p>one</p><p>two</p><p>three</p>");
    view.dispatch(view.state.tr.setSelection(BlockSelection.create(view.state.doc, 0, 5)));
    press("Mod-Shift-ArrowDown");
    expect(blocks(view)).toEqual(["three", "one", "two"]);
    expect(texts(view.state.selection)).toEqual(["one", "two"]);
    press("Mod-d");
    expect(blocks(view)).toEqual(["three", "one", "two", "one", "two"]);
    expect(texts(view.state.selection)).toEqual(["one", "two"]);
    expect(view.state.selection.from).toBe(17);
  });

  test("an action on their text applies to each and leaves them selected", () => {
    const { view, run } = page("<p>one</p><p>two</p><p>three</p>");
    view.dispatch(view.state.tr.setSelection(BlockSelection.create(view.state.doc, 0, 5)));
    run(keepBlockSelection(setHeading({ level: 2 })));
    expect(view.state.doc.child(0).type.name).toBe("heading");
    expect(view.state.doc.child(1).type.name).toBe("heading");
    expect(view.state.doc.child(2).type.name).toBe("paragraph");
    expect(texts(view.state.selection)).toEqual(["one", "two"]);
  });

  test("copying takes the blocks whole, and the selection survives JSON", () => {
    const { view } = page("<p>one</p><p>two</p>");
    const selection = BlockSelection.create(view.state.doc, 5, 0);
    expect(selection.content().content.childCount).toBe(2);
    expect(selection.anchorBlock).toBe(5);
    expect(selection.headBlock).toBe(0);
    expect(Selection.fromJSON(view.state.doc, selection.toJSON()).eq(selection)).toBe(true);
  });
});

test("a margin drag survives a collaborator shortening the document under it", () => {
  const { view, select } = (current = setup(union(defineBasicExtension(), defineBlockSelection()), "<p>one</p><p>two two two</p>"));
  select(view.state.doc.content.size - 1);
  const doc = view.dom.ownerDocument;
  // jsdom lays nothing out: every rect is 0, so the box crosses no block and restores the selection from before it.
  view.dom.dispatchEvent(new MouseEvent("mousedown", { button: 0, clientX: 0, clientY: 0, bubbles: true, cancelable: true }));
  doc.dispatchEvent(new MouseEvent("mousemove", { clientX: 0, clientY: 10, bubbles: true }));
  view.dispatch(view.state.tr.delete(5, view.state.doc.content.size).setMeta("addToHistory", false));
  expect(() => doc.dispatchEvent(new MouseEvent("mousemove", { clientX: 0, clientY: 20, bubbles: true }))).not.toThrow();
  expect(view.state.selection.from).toBeLessThanOrEqual(view.state.doc.content.size);
});
