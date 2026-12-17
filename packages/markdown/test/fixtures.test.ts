import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Node } from "prosemirror-model";
import { describe, expect, test, vi } from "vitest";
import { markdown, markdownFor, page } from "./setup";

const fixture = (name: string) => readFileSync(join(process.cwd(), "test/fixtures", name), "utf8");

/** The top-level blocks' names. */
const names = (doc: Node) => doc.content.content.map((n) => n.type.name);

describe("a project README", () => {
  const doc = markdown.parse(fixture("readme.md"));

  test("reads as blocks, with HTML kept as code and comments dropped", () => {
    expect(names(doc)).toEqual([
      "code_block", // the centered logo's HTML
      "heading",
      "paragraph", // badges
      "paragraph",
      "callout", // > [!NOTE]
      "heading",
      "bullet_list",
      "heading",
      "code_block",
      "heading",
      "ordered_list",
      "table",
      "heading",
      "paragraph",
      "paragraph",
      "checklist_item",
      "checklist_item",
      "checklist_item",
      "checklist_item", // nested under "Remote cache", it follows it
      "horizontal_rule",
      "paragraph",
      "heading",
      "paragraph",
    ]);
    expect(doc.child(0).attrs.language).toBe("html");
    expect(doc.child(4).attrs).toMatchObject({ icon: "ℹ️", color: "blue" });
    expect(doc.child(8).attrs.language).toBe("bash"); // sh, normalized
    // A fenced block inside a list item keeps its language.
    expect(doc.child(10).firstChild!.child(1).attrs.language).toBe("toml");
    expect(doc.child(15).attrs.checked).toBe(true);
    expect(doc.child(17).attrs.checked).toBe(false);
  });

  test("links, badges, inline HTML and bare addresses", () => {
    const badges = doc.child(2);
    const images: string[] = [];
    badges.descendants((n) => {
      if (n.type.name === "image_inline") images.push(n.attrs.src);
    });
    expect(images).toEqual(["https://github.com/example/tern/actions/workflows/ci.yml/badge.svg", "https://img.shields.io/npm/v/tern.svg"]);
    expect(badges.firstChild!.marks[0]!.attrs.href).toBe("https://github.com/example/tern/actions");
    // <kbd> has no node: its text is kept as it was written.
    expect(doc.child(13).textContent).toBe("With --watch, Tern keeps going after the first run. Press <kbd>q</kbd> to stop.");
    const last = doc.child(20);
    const links: string[] = [];
    last.descendants((n) => {
      for (const m of n.marks) if (m.type.name === "link") links.push(m.attrs.href);
    });
    expect(links).toEqual(["https://example.com/tern", "CHANGELOG.md"]);
    expect(last.textContent).toContain("old");
  });

  test("a table's header and cells, an escaped pipe kept", () => {
    const table = doc.child(11);
    expect(table.firstChild!.firstChild!.type.name).toBe("table_header");
    expect(table.child(3).child(2).textContent).toBe("Prints the plan, | and runs nothing");
  });

  test("written out and read again, it is the same document", () => {
    const again = markdown.parse(markdown.serialize(doc));
    expect(again.toJSON()).toEqual(doc.toJSON());
  });
});

describe("notes with what Markdown has no syntax for", () => {
  const pageMarkdown = markdownFor(page());
  const doc = pageMarkdown.parse(fixture("notes.md"));

  test("front matter is the page's title and settings", () => {
    expect(doc.firstChild!.type.name).toBe("title");
    expect(doc.firstChild!.textContent).toBe("Weekly notes");
    expect(doc.attrs).toMatchObject({ icon: "🗒️", fullWidth: true, font: "default" });
  });

  test("containers, math, mentions and highlights", () => {
    expect(names(doc)).toEqual(["title", "callout", "column_list", "math_block", "paragraph", "table_of_contents"]);
    const columns = doc.child(2);
    expect(columns.childCount).toBe(2);
    expect(names(columns.child(1))).toEqual(["paragraph", "checklist_item"]);
    const types: string[] = [];
    doc.descendants((n) => {
      types.push(n.type.name);
    });
    expect(types).toContain("math_inline");
    expect(types).toContain("mention");
  });

  test("structured front matter gives title and settings only", () => {
    // front matter with lists and mappings still gives the title and settings it has, and no content
    const read = pageMarkdown.parse("---\ntitle: Hello\ntags:\n  - a\n  - b\nauthor:\n  name: A\nfullWidth: true\n---\n\nBody\n");
    expect(read.firstChild!.textContent).toBe("Hello");
    expect(read.attrs).toMatchObject({ fullWidth: true });
    expect(names(read)).toEqual(["title", "paragraph"]);
    expect(read.lastChild!.textContent).toBe("Body");
  });

  test("an untakeable setting stays at its default", () => {
    // a setting the page can't take stays at its default, checked without walking the document
    const body = Array.from({ length: 2000 }, (_, i) => `Line ${i}`).join("\n\n");
    const check = vi.spyOn(Node.prototype, "check");
    const read = pageMarkdown.parse(`---\ntitle: T\nfont: comic\nfullWidth: true\n---\n\n${body}\n`);
    const checked = check.mock.calls.length;
    check.mockRestore();
    expect(read.attrs).toMatchObject({ font: "default", fullWidth: true });
    expect(read.childCount).toBe(2001);
    // Each setting is checked on a page of a title and a line, never the 2,000 lines.
    expect(checked).toBeLessThan(100);
  });

  test("written out, it is the file again", () => {
    expect(pageMarkdown.serialize(doc)).toBe(fixture("notes.md").replace('icon: "🗒️"\nfullWidth: true', 'fullWidth: true\nicon: "🗒️"'));
  });
});
