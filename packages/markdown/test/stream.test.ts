import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Node } from "prosemirror-model";
import { describe, expect, test, vi } from "vitest";
import { streamMarkdown } from "../src";
import { markdown, markdownFor, page } from "./setup";

const fixture = (name: string) => readFileSync(join(process.cwd(), "test/fixtures", name), "utf8");

/** `text` in pieces of `size` characters, as a model sends tokens. */
const tokens = (text: string, size = 4) => Array.from({ length: Math.ceil(text.length / size) }, (_, i) => text.slice(i * size, (i + 1) * size));

/** What the document so far is after `text` has arrived whole, unfinished. */
const sofar = (text: string) => streamMarkdown(markdown).push(text).toJSON();

const doc = (...content: unknown[]) => ({ type: "doc", content });
const p = (...content: unknown[]) => ({ type: "paragraph", content });
const text = (value: string, marks?: unknown[]) => (marks ? { type: "text", text: value, marks } : { type: "text", text: value });

describe("streamed, a reply reads as Markdown.parse reads it whole", () => {
  test.each(["readme.md", "notes.md"])("%s, four characters at a time", (name) => {
    const source = fixture(name);
    const stream = streamMarkdown(markdown);
    for (const token of tokens(source)) stream.push(token);
    expect(stream.text).toBe(source);
    expect(stream.done().toJSON()).toEqual(markdown.parse(source).toJSON());
  });

  test("with CRLF line breaks split across tokens", () => {
    const source = "One\r\n\r\n- a\r\n- b\r\n\r\n```js\r\nx\r\n```\r\n";
    const stream = streamMarkdown(markdown);
    for (const token of tokens(source, 1)) stream.push(token);
    expect(stream.done().toJSON()).toEqual(markdown.parse(source).toJSON());
  });

  test("streaming into a page keeps every prefix valid", () => {
    // into a page, whose title comes first: every document so far is valid, one title and the blocks
    const pageMarkdown = markdownFor(page());
    const source = "Intro paragraph.\n\n## A heading\n\n- one\n- two\n\nLast words.\n";
    const stream = streamMarkdown(pageMarkdown);
    for (const token of tokens(source)) {
      const doc = stream.push(token);
      doc.check();
      expect(doc.firstChild?.type.name).toBe("title");
      expect(doc.content.content.filter((n) => n.type.name === "title")).toHaveLength(1);
    }
    expect(stream.doc.content.content.map((n) => n.type.name)).toEqual(["title", "paragraph", "heading", "bullet_list", "paragraph"]);
    expect(stream.done().toJSON()).toEqual(pageMarkdown.parse(source).toJSON());
  });

  test("a finished block reads as written", () => {
    const stream = streamMarkdown(markdown);
    // While the heading is being written, the paragraph's `[` reads as a link to come; once the
    // heading is followed by more, the paragraph is read as it is.
    stream.push("See [x\n# Head\n\nNe");
    expect(stream.doc.child(0).textContent).toBe("See [x");
    expect(stream.done().toJSON()).toEqual(markdown.parse("See [x\n# Head\n\nNe").toJSON());
  });

  test("a block stays the same node once another starts", () => {
    const stream = streamMarkdown(markdown);
    stream.push("First paragraph.\n\nSecond ");
    const first = stream.doc.child(0);
    stream.push("paragraph.\n\n- one\n- tw");
    const second = stream.doc.child(1);
    expect(stream.doc.child(0)).toBe(first);
    stream.push("o\n\nDone.");
    expect(stream.doc.child(0)).toBe(first);
    expect(stream.doc.child(1)).toBe(second);
    const done = stream.done();
    expect(done.child(0)).toBe(first);
    expect(done.child(1)).toBe(second);
    expect(done.childCount).toBe(4);
  });
});

describe("the block being written reads as it will once finished", () => {
  test("open emphasis and code close after the last word", () => {
    expect(sofar("Hello **wor")).toEqual(doc(p(text("Hello "), text("wor", [{ type: "strong" }]))));
    expect(sofar("Use `git br")).toEqual(doc(p(text("Use "), text("git br", [{ type: "code" }]))));
    expect(sofar("a ~~gone ")).toEqual(doc(p(text("a "), text("gone", [{ type: "strike" }]))));
    expect(sofar("**bold** and _it")).toEqual(doc(p(text("bold", [{ type: "strong" }]), text(" and "), text("it", [{ type: "em" }]))));
  });

  test("an empty marker drops; snake_case isn't emphasis", () => {
    // a marker with nothing after it yet is left out; snake_case and a list's * aren't emphasis
    expect(sofar("Hello **")).toEqual(doc(p(text("Hello"))));
    expect(sofar("a snake_case_na")).toEqual(doc(p(text("a snake_case_na"))));
    expect(sofar("* one *two")).toMatchObject({ content: [{ type: "bullet_list" }] });
  });

  test("a link shows its text while its address comes", () => {
    expect(sofar("See [the do")).toEqual(doc(p(text("See the do"))));
    expect(sofar("See [the docs](https://exa")).toEqual(
      doc(p(text("See "), text("the docs", [{ type: "link", attrs: expect.objectContaining({ href: "https://exa" }) }]))),
    );
  });

  test("an unclosed fence is a code block so far", () => {
    expect(sofar("```py\nprint('**hi')\n``")).toEqual(
      doc({ type: "code_block", attrs: expect.objectContaining({ language: "python" }), content: [text("print('**hi')")] }),
    );
  });

  test("an open equation is an equation so far", () => {
    const math = (tex: string) => ({ type: "math_block", content: [text(tex)] });
    expect(sofar("$$\nx^2")).toEqual(doc(math("x^2")));
    expect(sofar("$$\nx^2\n\ny")).toEqual(doc(math("x^2\n\ny")));
    const source = "$$\nx^2\n\ny\n$$\n\nafter\n";
    const stream = streamMarkdown(markdown);
    // Never its dollars as text in a paragraph.
    for (const char of source) expect(stream.push(char).firstChild?.textContent).not.toContain("$");
    expect(stream.doc.toJSON()).toEqual(doc(math("x^2\n\ny"), p(text("after"))));
  });

  test("a line that is only a marker so far waits for its text", () => {
    const one = { type: "ordered_list" };
    expect(sofar("1. One\n2")).toMatchObject({ content: [{ ...one, content: [{ content: [p(text("One"))] }] }] });
    expect(sofar("1. One\n2.")).toMatchObject({ content: [{ ...one, content: [{}] }] });
    expect((streamMarkdown(markdown).push("- a\n- ").firstChild as Node).childCount).toBe(1);
    // Not a heading underlined, nor a rule, nor a quote, yet.
    expect(sofar("Title\n--")).toEqual(doc(p(text("Title"))));
    expect(sofar("Title\n\n>")).toEqual(doc(p(text("Title"))));
    expect(sofar("Title\n\n#")).toEqual(doc(p(text("Title"))));
  });

  test("done() reads the text exactly, closing nothing", () => {
    const stream = streamMarkdown(markdown);
    stream.push("Hello **wor");
    expect(stream.done().toJSON()).toEqual(doc(p(text("Hello **wor"))));
  });
});

test("each push reads only unfinished blocks", () => {
  // 5,000 tokens: each push reads only the blocks still being written, not the reply so far
  const block = (i: number) =>
    i % 3 === 0
      ? `Paragraph ${i} with **bold**, \`code\` and a [link](https://example.com/${i}).\n\n`
      : i % 3 === 1
        ? `- item ${i}\n- another, *emphasised*\n\n`
        : `\`\`\`ts\nconst x${i} = ${i};\nconsole.log(x${i});\n\`\`\`\n\n`;
  let source = "";
  for (let i = 0; source.length < 5000 * 4; i++) source += block(i);
  const pieces = tokens(source).slice(0, 5000);
  const stream = streamMarkdown(markdown);
  // The characters markdown-it is given, per push: the work a push does.
  const tokenize = vi.spyOn(markdown.parser.tokenizer, "parse");
  let most = 0;
  for (const piece of pieces) {
    tokenize.mockClear();
    stream.push(piece);
    most = Math.max(
      most,
      tokenize.mock.calls.reduce((sum, [text]) => sum + String(text).length, 0),
    );
  }
  tokenize.mockRestore();
  stream.done();
  // A block here is under 90 characters; a push reads the open one, and once the one it finished.
  expect(most).toBeLessThan(300);
  expect(stream.text.length).toBeGreaterThan(19_000);
});
