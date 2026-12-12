import { setup } from "@editor-components/test-utils";
import { afterEach, describe, expect, test } from "vitest";
import { toggleBlockquote } from "../src/blockquote";
import { setHeading } from "../src/heading";
import { undo } from "../src/history";
import { toggleBulletList, toggleOrderedList } from "../src/list";
import { setParagraph } from "../src/paragraph";
import { setToggleHeading } from "../src/toggle-heading";
import { turnInto } from "@editor-components/extensions/block-types";
import { defineBasicExtension } from "@editor-components/basic";

let current: ReturnType<typeof setup> | undefined;
afterEach(() => current?.destroy());

/** A basic page with `html`, the cursor in the text `at`. */
function page(html: string, at: string, to?: string) {
  current = setup(defineBasicExtension(), html);
  const { view, select } = current;
  const find = (text: string) => {
    let found = -1;
    view.state.doc.descendants((node, pos) => {
      if (node.isText && node.text === text) found = pos;
    });
    return found;
  };
  select(find(at) + 1, to ? find(to) + 1 : undefined);
  return current;
}

const list = "<ul><li><p>a</p></li><li><p>b</p><ul><li><p>b1</p></li></ul></li><li><p>c</p></li></ul>";

describe("turnInto", () => {
  test("a bulleted item becomes a top-level heading; its children follow it out and its neighbours stay listed", () => {
    const { run, doc } = page(list, "b");
    expect(run(turnInto(setHeading({ level: 1 })))).toBe(true);
    expect(doc()).toBe(
      'doc(bullet_list(list_item(paragraph("a"))), heading("b"), bullet_list(list_item(paragraph("b1"))), bullet_list(list_item(paragraph("c"))))',
    );
  });

  test("asked without dispatch, it answers as it would run, building no state", () => {
    const { view } = page("<blockquote><p>q</p></blockquote><p>t</p>", "q");
    expect(turnInto(setParagraph)(view.state)).toBe(true);
    expect(turnInto(setHeading({ level: 1 }))(view.state)).toBe(true);
    view.destroy();
    const text = page("<p>t</p>", "t");
    expect(turnInto(setParagraph)(text.view.state)).toBe(setParagraph(text.view.state));
    expect(turnInto(setHeading({ level: 1 }))(text.view.state)).toBe(true);
  });

  test("one undo puts the item back", () => {
    const { run, doc, view } = page(list, "b");
    const before = doc();
    run(turnInto(setHeading({ level: 1 })));
    undo(view.state, view.dispatch);
    expect(doc()).toBe(before);
  });

  test("a nested item becomes a heading under its parent item, as a child of it", () => {
    const { run, doc } = page(list, "b1");
    run(turnInto(setHeading({ level: 2 })));
    expect(doc()).toBe('doc(bullet_list(list_item(paragraph("a")), list_item(paragraph("b"), heading("b1")), list_item(paragraph("c"))))');
  });

  test("several items become headings, and a nested one under them stays an item", () => {
    const { run, doc } = page(list, "a", "c");
    run(turnInto(setHeading({ level: 2 })));
    expect(doc()).toBe('doc(heading("a"), heading("b"), bullet_list(list_item(paragraph("b1"))), heading("c"))');
  });

  test("an item becomes a toggle heading with its children inside", () => {
    const { run, doc } = page(list, "b");
    run(turnInto(setToggleHeading({ level: 1 }), { into: "toggle_heading", children: true }));
    expect(doc()).toBe(
      'doc(bullet_list(list_item(paragraph("a"))), toggle_heading(heading("b"), bullet_list(list_item(paragraph("b1")))), bullet_list(list_item(paragraph("c"))))',
    );
  });

  test("a bulleted item becomes a numbered one, keeping its children", () => {
    const { run, doc } = page(list, "b");
    run(turnInto(toggleOrderedList, { into: "ordered_list", children: true }));
    expect(doc()).toBe(
      'doc(bullet_list(list_item(paragraph("a"))), ordered_list(list_item(paragraph("b"), bullet_list(list_item(paragraph("b1"))))), bullet_list(list_item(paragraph("c"))))',
    );
  });

  test("a quote becomes text or a heading, leaving the quote", () => {
    const { run, doc } = page("<blockquote><p>q</p></blockquote>", "q");
    run(turnInto(setParagraph));
    expect(doc()).toBe('doc(paragraph("q"))');
    run(turnInto(toggleBlockquote, { into: "blockquote", children: true }));
    run(turnInto(setHeading({ level: 1 })));
    expect(doc()).toBe('doc(heading("q"))');
  });

  test("a toggle heading becomes a heading; what was inside follows it", () => {
    const { run, doc } = page("<p>h</p><p>x</p>", "h");
    run(setToggleHeading({ level: 1 }));
    expect(doc()).toBe('doc(toggle_heading(heading("h")), paragraph("x"))');
    run(turnInto(setHeading({ level: 2 })));
    expect(doc()).toBe('doc(heading("h"), paragraph("x"))');
  });

  test("a heading becomes a bulleted item", () => {
    const { run, doc } = page("<h1>h</h1>", "h");
    run(turnInto(toggleBulletList, { into: "bullet_list", children: true }));
    expect(doc()).toBe('doc(bullet_list(list_item(paragraph("h"))))');
  });

  test("a dry run says whether it can run, and changes nothing", () => {
    const { view, doc } = page(list, "b");
    const before = doc();
    expect(setHeading({ level: 1 })(view.state)).toBe(false);
    expect(turnInto(setHeading({ level: 1 }))(view.state)).toBe(true);
    expect(doc()).toBe(before);
  });
});
