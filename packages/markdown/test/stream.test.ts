import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Node } from "prosemirror-model";
import { describe, expect, test } from "vitest";
import { fromMarkdown, streamMarkdown } from "../src";
import { schema } from "./setup";

const fixture = (name: string) => readFileSync(join(process.cwd(), "test/fixtures", name), "utf8");

/** `text` in pieces of `size` characters, as a model sends tokens. */
const tokens = (text: string, size = 4) => Array.from({ length: Math.ceil(text.length / size) }, (_, i) => text.slice(i * size, (i + 1) * size));

/** What the document so far is after `text` has arrived whole, unfinished. */
const sofar = (text: string) => streamMarkdown(schema).push(text).toJSON();

const doc = (...content: unknown[]) => ({ type: "doc", content });
const p = (...content: unknown[]) => ({ type: "paragraph", content });
const text = (value: string, marks?: unknown[]) => (marks ? { type: "text", text: value, marks } : { type: "text", text: value });

describe("streamed, a reply reads as fromMarkdown reads it whole", () => {
  test.each(["readme.md", "notes.md"])("%s, four characters at a time", (name) => {
    const markdown = fixture(name);
    const stream = streamMarkdown(schema);
    for (const token of tokens(markdown)) stream.push(token);
    expect(stream.text).toBe(markdown);
    expect(stream.done().toJSON()).toEqual(fromMarkdown(markdown, schema).toJSON());
  });

  test("with CRLF line breaks split across tokens", () => {
    const markdown = "One\r\n\r\n- a\r\n- b\r\n\r\n```js\r\nx\r\n```\r\n";
    const stream = streamMarkdown(schema);
    for (const token of tokens(markdown, 1)) stream.push(token);
    expect(stream.done().toJSON()).toEqual(fromMarkdown(markdown, schema).toJSON());
  });

  test("a block, once another starts after it, is the same node until the end", () => {
    const stream = streamMarkdown(schema);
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

  test("a marker with nothing after it yet is left out; snake_case and a list's * aren't emphasis", () => {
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

  test("an unclosed fence is a code block of what has come, its own markers untouched", () => {
    expect(sofar("```py\nprint('**hi')\n``")).toEqual(
      doc({ type: "code_block", attrs: expect.objectContaining({ language: "python" }), content: [text("print('**hi')")] }),
    );
  });

  test("a line that is only a marker so far waits for its text", () => {
    const one = { type: "ordered_list" };
    expect(sofar("1. One\n2")).toMatchObject({ content: [{ ...one, content: [{ content: [p(text("One"))] }] }] });
    expect(sofar("1. One\n2.")).toMatchObject({ content: [{ ...one, content: [{}] }] });
    expect((streamMarkdown(schema).push("- a\n- ").firstChild as Node).childCount).toBe(1);
    // Not a heading underlined, nor a rule, nor a quote, yet.
    expect(sofar("Title\n--")).toEqual(doc(p(text("Title"))));
    expect(sofar("Title\n\n>")).toEqual(doc(p(text("Title"))));
    expect(sofar("Title\n\n#")).toEqual(doc(p(text("Title"))));
  });

  test("done() reads the text exactly, closing nothing", () => {
    const stream = streamMarkdown(schema);
    stream.push("Hello **wor");
    expect(stream.done().toJSON()).toEqual(doc(p(text("Hello **wor"))));
  });
});

test("5,000 tokens: each push parses only the open block", () => {
  const block = (i: number) =>
    i % 3 === 0
      ? `Paragraph ${i} with **bold**, \`code\` and a [link](https://example.com/${i}).\n\n`
      : i % 3 === 1
        ? `- item ${i}\n- another, *emphasised*\n\n`
        : `\`\`\`ts\nconst x${i} = ${i};\nconsole.log(x${i});\n\`\`\`\n\n`;
  let markdown = "";
  for (let i = 0; markdown.length < 5000 * 4; i++) markdown += block(i);
  const pieces = tokens(markdown).slice(0, 5000);
  const stream = streamMarkdown(schema);
  const start = performance.now();
  for (const piece of pieces) stream.push(piece);
  const perToken = (performance.now() - start) / pieces.length;
  stream.done();
  console.log(`streamMarkdown: ${pieces.length} tokens, ${perToken.toFixed(3)} ms a token, ${stream.doc.childCount} blocks`);
  // Generous: a whole re-parse per token of this reply is several times this.
  expect(perToken).toBeLessThan(2);
});
