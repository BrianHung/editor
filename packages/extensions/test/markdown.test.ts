import { union } from "@editor-components/core";
import { defineTable } from "@editor-components/table";
import { setup } from "@editor-components/test-utils";
import { marked } from "marked";
import { afterEach, describe, expect, test } from "vitest";
import { defineBasicExtension, defineMarkdownPaste, defineTypography } from "../src";

/** Paste plain text, as from a Markdown file: no HTML with it. */
const paste = (view: ReturnType<typeof setup>["view"], text: string) => {
  const event = Object.assign(new Event("paste", { bubbles: true, cancelable: true }), {
    clipboardData: { getData: (type: string) => (type === "text/plain" ? text : "") },
  });
  view.dom.dispatchEvent(event);
};

let current: ReturnType<typeof setup> | undefined;
afterEach(() => current?.destroy());
const page = (content = "<p></p>") =>
  (current = setup(
    union(defineBasicExtension(), defineTable(), defineTypography(), defineMarkdownPaste({ toHTML: (md) => marked.parse(md, { async: false }) })),
    content,
  ));

describe("Markdown as you type", () => {
  test("~text~ strikes, and arrows and signs replace their pairs, leaving --- for a divider", () => {
    const { doc, type, select } = page();
    select(1);
    type("~gone~ a->b <- 1>=0 x!=y a--b");
    expect(doc()).toBe('doc(paragraph(strike("gone"), " a→b ← 1≥0 x≠y a—b"))');
    const divider = page();
    divider.select(1);
    divider.type("---");
    expect(divider.doc()).toBe("doc(horizontal_rule, paragraph)");
  });
});

describe("pasted Markdown", () => {
  test("becomes headings, lists, to-dos, code with its language, tables and marks", () => {
    const { view, doc, select } = page();
    select(1);
    paste(
      view,
      [
        "# Plan",
        "",
        "- [x] Write",
        "- [ ] Ship",
        "",
        "1. **One** and [a link](https://example.com)",
        "",
        "```ts",
        "const a = 1;",
        "```",
        "",
        "| A | B |",
        "| - | - |",
        "| 1 | 2 |",
      ].join("\n"),
    );
    const names = view.state.doc.content.content.map((n) => n.type.name);
    expect(names.slice(0, 6)).toEqual(["heading", "checklist_item", "checklist_item", "ordered_list", "code_block", "table"]);
    expect(view.state.doc.child(1).attrs.checked).toBe(true);
    expect(view.state.doc.child(4).attrs.language).toBe("typescript");
    expect(doc()).toContain('strong("One")');
    expect(doc()).toContain("link");
  });

  test("a line of plain text, or text in code, is pasted as it is", () => {
    const { view, doc, select } = page("<p>ab</p>");
    select(2);
    paste(view, "plain words");
    expect(doc()).toBe('doc(paragraph("aplain wordsb"))');
    const inline = page("<p>ab</p>");
    inline.select(2);
    paste(inline.view, "**bold**");
    expect(inline.doc()).toBe('doc(paragraph("a", strong("bold"), "b"))');
  });
});
