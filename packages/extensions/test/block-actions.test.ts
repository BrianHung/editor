import { union } from "@editor-components/core";
import { htmlOf } from "@editor-components/core/serialize";
import { table } from "@editor-components/table";
import type { Node } from "prosemirror-model";
import { NodeSelection, Selection, TextSelection } from "prosemirror-state";
import type { Mappable } from "prosemirror-transform";
import { afterEach, describe, expect, test } from "vitest";
import { blockActions } from "../src/block-actions";
import { color } from "../src/color";
import { doc } from "../src/doc";
import { paragraph } from "../src/paragraph";
import { textAlign } from "../src/text-align";
import { basicSetup } from "@editor-components/basic";
import { flatListSetup } from "@editor-components/test-utils/flat-list-setup";
import { setup } from "@editor-components/test-utils";

let current: ReturnType<typeof setup> | undefined;
const page = (content?: Parameters<typeof setup>[1]) => (current = setup(basicSetup(), content));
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
  test("⌘⇧↑ and ⌘⇧↓ move the cursor's block", () => {
    const { view, press, select } = page(({ doc, p }) => doc(p("one"), p("two"), p("three")));
    select(8); // "tw|o"
    expect(press("Mod-Shift-ArrowUp")).toBe(true);
    expect(blocks(view).slice(0, 3)).toEqual(["two", "one", "three"]);
    expect(view.state.selection.$from.parent.textContent).toBe("two");
    expect(view.state.selection.$from.parentOffset).toBe(2);
    // Not past the start of their container.
    expect(press("Mod-Shift-ArrowUp")).toBe(false);
    press("Alt-Shift-ArrowDown");
    press("Alt-Shift-ArrowDown");
    expect(blocks(view).slice(0, 3)).toEqual(["one", "three", "two"]);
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
    const { view, press, select } = page(({ doc, p }) => doc(p("one"), p("two"), p("three")));
    select(2, 8);
    press("Mod-Shift-ArrowDown");
    expect(blocks(view).slice(0, 3)).toEqual(["three", "one", "two"]);
  });

  test("table cells don't move or duplicate as blocks", () => {
    const { view, press, select } = (current = setup(union(basicSetup(), table()), ({ doc, p, table, td, tr }) =>
      doc(table(tr(td(p("a")), td(p("b"))), tr(td(p("c")), td(p("d"))))),
    ));
    const before = view.state.doc.toString();
    select(posOf(view, "b"));
    press("Mod-Shift-ArrowUp");
    press("Mod-d");
    expect(view.state.doc.toString()).toBe(before);
  });

  test("moving a toggle heading or list item moves its body", () => {
    // a toggle heading's heading moves the whole toggle, and a list item's later block stays below its paragraph
    const { view, run, select } = page();
    load(view, [
      { type: "toggle_heading", content: [{ type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "t" }] }, para("b")] },
      {
        type: "bullet_list",
        content: [{ type: "list_item", content: [para("p"), { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "h" }] }] }],
      },
    ]);
    select(posOf(view, "t"));
    run(blockActions.moveDown);
    expect(view.state.doc.firstChild!.type.name).toBe("bullet_list");
    expect(run(blockActions.selectAt(posOf(view, "t") - 1))).toBe(true);
    run(blockActions.moveUp);
    expect(view.state.doc.firstChild!.type.name).toBe("toggle_heading");
    select(posOf(view, "h"));
    expect(run(blockActions.moveUp)).toBe(false);
    expect(view.state.doc.child(1).toString()).toBe('bullet_list(list_item(paragraph("p"), heading("h")))');
  });
});

describe("duplicating and deleting blocks", () => {
  test("⌘D duplicates the block below in one undo step", () => {
    const { view, press, select } = page(({ doc, h2, p }) => doc(h2("Title"), p("after")));
    select(3);
    press("Mod-d");
    expect(view.state.doc.child(1).type.name).toBe("heading");
    expect(view.state.selection.from).toBe(3 + 7);
    press("Mod-z");
    expect(blocks(view).slice(0, 2)).toEqual(["Title", "after"]);
  });

  test("blockActions.remove removes the block and keeps a cursor", () => {
    const { view, run, select } = page(({ doc, p }) => doc(p("one"), p("two")));
    select(7);
    run(blockActions.remove);
    expect(blocks(view)).toEqual(["one"]);
    expect(view.state.selection.empty).toBe(true);
  });

  test("selected whole blocks are exactly those blocks", () => {
    // whole blocks selected as such are those blocks: an item's first paragraph alone, a list's every item
    const { view, run, doc } = page("<p>before</p><ul><li><p>title</p><p>x</p></li></ul><p>after</p>");
    // Between blocks, as a block selection's ends are: around the item's first paragraph.
    view.dispatch(view.state.tr.setSelection(new Span(view.state.doc.resolve(10), view.state.doc.resolve(17))));
    run(blockActions.remove);
    expect(doc()).toBe('doc(paragraph("before"), bullet_list(list_item(paragraph("x"))), paragraph("after"))');
    const both = page("<ul><li><p>a</p></li><li><p>b</p></li></ul><p>after</p>");
    both.view.dispatch(both.view.state.tr.setSelection(new Span(both.view.state.doc.resolve(1), both.view.state.doc.resolve(11))));
    both.run(blockActions.duplicate);
    expect(both.doc()).toBe(
      'doc(bullet_list(list_item(paragraph("a")), list_item(paragraph("b")), list_item(paragraph("a")), list_item(paragraph("b"))), paragraph("after"))',
    );
  });

  test("selectBlockAt selects a list item from its paragraph", () => {
    const { view, run } = page("<ul><li><p>a</p></li><li><p>b</p></li></ul>");
    expect(blockActions.rangeAt(view.state, 2)?.from).toBe(1);
    run(blockActions.selectAt(2));
    expect(view.state.selection).toBeInstanceOf(NodeSelection);
    expect((view.state.selection as NodeSelection).node.type.name).toBe("list_item");
  });
});

/** A kind of selection the editor doesn't know by name: no JSON id, only its own `map`. */
class Span extends Selection {
  map(doc: Node, mapping: Mappable): Selection {
    return new Span(doc.resolve(mapping.map(this.anchor)), doc.resolve(mapping.map(this.head)));
  }
  eq(other: Selection): boolean {
    return other instanceof Span && other.anchor === this.anchor && other.head === this.head;
  }
  toJSON() {
    return { type: "span", anchor: this.anchor, head: this.head };
  }
}

test("moving a block keeps any selection on it", () => {
  const { view, run } = page(({ doc, p }) => doc(p("one"), p("two")));
  view.dispatch(view.state.tr.setSelection(new Span(view.state.doc.resolve(1), view.state.doc.resolve(3))));
  run(blockActions.moveDown);
  expect(blocks(view)).toEqual(["two", "one"]);
  expect(view.state.selection).toBeInstanceOf(Span);
  expect([view.state.selection.anchor, view.state.selection.head]).toEqual([6, 8]);
});

describe("colors", () => {
  test("text color and background are set and read apart", () => {
    // text color and background are set apart, by a palette's name or a CSS color, and read back
    const { view, run, select, press } = page(({ doc, p }) => doc(p("hello")));
    select(1, 6);
    run(color.set("red"));
    press("Mod-Shift-h");
    expect([color.textColorOf(view.state), color.backgroundOf(view.state)]).toEqual(["red", "yellow"]);
    const mark = view.dom.querySelector("mark");
    expect(mark?.dataset).toMatchObject({ color: "red", background: "yellow" });
    expect([mark?.style.color, mark?.style.backgroundColor]).toEqual(["var(--editor-color-red)", "var(--editor-background-yellow)"]);
    run(color.setBackground("#ffee00"));
    run(color.set(null));
    expect(view.dom.querySelector<HTMLElement>("[data-background]")?.style.cssText).toBe("background-color: rgb(255, 238, 0);");
    run(color.setBackground(null));
    expect(view.state.doc.rangeHasMark(1, 6, view.state.schema.marks.color!)).toBe(false);
    // A selection of mixed colors has no one color.
    select(1, 3);
    run(color.set("blue"));
    select(1, 6);
    expect(color.textColorOf(view.state)).toBeNull();
  });

  test("inline code, which excludes every other mark, takes no color", () => {
    const { view, select } = page(({ code, doc, p }) => doc(p(code("hello"))));
    select(1, 6);
    expect(color.set("red")(view.state)).toBe(false);
    select(3);
    expect(color.setBackground("yellow")(view.state)).toBe(false);
  });

  test("a palette is CSS for both schemes, and HTML for one", () => {
    const palette = { red: { color: "#e03e3e", background: { light: "#fdebec", dark: "#522e2a" } } };
    expect(color.paletteCSS(palette, ".app")).toBe(".app {\n  --editor-color-red: #e03e3e;\n  --editor-background-red: light-dark(#fdebec, #522e2a);\n}\n");
    const { view, run, select } = page(({ doc, p }) => doc(p("hi")));
    select(1, 3);
    run(color.setBackground("red"));
    const html = htmlOf(view.state.doc, { serializer: color.serializer(view.state.schema, { palette, scheme: "dark" }) });
    expect(html).toContain('<mark data-background="red" style="background-color: rgb(82, 46, 42);">hi</mark>');
    expect(htmlOf(view.state.doc)).toContain("var(--editor-background-red)");
  });

  test("blocks given colors keep them beside their other styles", () => {
    current = setup(union(doc(), paragraph(), textAlign(), color({ blocks: ["paragraph"] })), ({ doc, p }) => doc(p("x")));
    current.run(textAlign.set("center"));
    current.run(color.setBlock({ background: "gray" }));
    const { style } = current.view.dom.querySelector("p")!;
    expect([style.textAlign, style.backgroundColor]).toEqual(["center", "var(--editor-background-gray)"]);
    // Written for outside the editor, the palette's color replaces the variable, and the alignment stays.
    const palette = { gray: { color: "#787774", background: "#f1f1ef" } };
    const html = htmlOf(current.view.state.doc, { serializer: color.serializer(current.view.state.schema, { palette, scheme: "light" }) });
    expect(html).toMatch(/<p[^>]*style="text-align: center; background-color: (#f1f1ef|rgb\(241, 241, 239\));?"/);
    expect(html).not.toContain("var(--editor-background-gray)");
  });

  test("a palette's HTML writes block and mark colors", () => {
    // a palette's HTML writes blocks' colors with its values, beside their other styles, and a mark inside one too
    const palette = { gray: { color: "#787774", background: { light: "#f1f1ef", dark: "#2f2f2f" } } };
    current = setup(union(doc(), paragraph(), textAlign(), color({ blocks: ["paragraph"] })), ({ doc, p }) => doc(p("x"), p("y")));
    current.run(textAlign.set("center"));
    current.run(color.setBlock({ background: "gray" }));
    current.select(4, 5);
    current.run(color.set("gray"));
    const { doc: content, schema } = current.view.state;
    const html = htmlOf(content, { serializer: color.serializer(schema, { palette, scheme: "dark" }) });
    expect(html).toBe(
      '<p style="text-align: center; background-color: rgb(47, 47, 47);" data-background="gray">x</p><p><span data-color="gray" style="color: rgb(120, 119, 116);">y</span></p>',
    );
    // The editor's own HTML is as it was.
    expect(htmlOf(content)).toContain("var(--editor-background-gray)");
  });

  test("subscript and superscript replace each other", () => {
    const { view, select, press } = page(({ doc, p }) => doc(p("x2")));
    select(2, 3);
    press("Mod-.");
    press("Mod-,");
    expect(view.state.doc.firstChild!.child(1).marks.map((m) => m.type.name)).toEqual(["subscript"]);
  });
});

describe("alignment", () => {
  test("aligns paragraphs and headings, and reads back from HTML", () => {
    current = setup(union(doc(), paragraph(), textAlign()), '<p style="text-align: center">a</p>');
    const { view, run, press } = current;
    expect(view.state.doc.firstChild!.attrs.align).toBe("center");
    press("Mod-Shift-r");
    expect(view.dom.querySelector("p")!.style.textAlign).toBe("right");
    run(textAlign.set(null));
    expect(view.state.doc.firstChild!.attrs.align).toBeNull();
  });
});

describe("the selection while focus is elsewhere", () => {
  test("shaded after blur, not while focused", () => {
    const { view, select } = page(({ doc, p }) => doc(p("hello")));
    select(1, 6);
    view.dom.dispatchEvent(new FocusEvent("focus"));
    expect(view.dom.querySelector("[data-inactive-selection]")).toBeNull();
    view.dom.dispatchEvent(new FocusEvent("blur"));
    expect(view.dom.querySelector("[data-inactive-selection]")?.textContent).toBe("hello");
  });
});

describe("adding a block beside another, as a block's + does", () => {
  const add = (view: ReturnType<typeof setup>["view"], pos: number, above = false) => blockActions.add(pos, { above })(view.state, view.dispatch);

  test("beside a list item adds another item", () => {
    // beside a list item, another item of the list; beside a list of one, an item inside it
    const { view } = page("<ul><li><p>a</p></li><li><p>b</p></li></ul><ol><li><p>c</p></li></ol>");
    const a = view.state.doc.resolve(posOf(view, "a")).before(2);
    expect(add(view, a)).toBe(true);
    expect(htmlOf(view.state.doc)).toContain("<ul><li><p>a</p></li><li><p></p></li><li><p>b</p></li></ul>");
    expect(view.state.selection.$from.parent.type.name).toBe("paragraph");
    expect(view.state.selection.$from.node(-1).type.name).toBe("list_item");
    // The numbered list of one item is the block its handle stands for: the item goes in it, above or below.
    const ol = view.state.doc.resolve(posOf(view, "c")).before(1);
    expect(add(view, ol, true)).toBe(true);
    expect(htmlOf(view.state.doc)).toContain("<ol><li><p></p></li><li><p>c</p></li></ol>");
  });

  test("beside a to-do or flat item adds one of its kind", () => {
    // beside a to-do, an unticked to-do; beside a flat list's item, an item of its kind; elsewhere a paragraph
    const { view } = page('<div data-node="checklist_item" data-checked="true"><div data-slot="checklist-text">done</div></div><h2>title</h2>');
    expect(add(view, 0)).toBe(true);
    expect(view.state.doc.child(1).type.name).toBe("checklist_item");
    expect(view.state.doc.child(1).attrs.checked).toBe(false);
    const heading = view.state.doc.child(0).nodeSize + view.state.doc.child(1).nodeSize;
    expect(add(view, heading)).toBe(true);
    expect(view.state.doc.child(3).type.name).toBe("paragraph");

    const flat = setup(flatListSetup(), '<ul><li><input type="checkbox" checked><p>task</p></li></ul>');
    expect(blockActions.add(0)(flat.view.state, flat.view.dispatch)).toBe(true);
    const [first, second] = [flat.view.state.doc.child(0), flat.view.state.doc.child(1)];
    expect([first.attrs.kind, second.type.name, second.attrs.kind, second.attrs.checked]).toEqual(["task", "list", "task", false]);
    flat.destroy();
  });
});
