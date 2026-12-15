import { defineBasicExtension } from "@editor-components/basic";
import { createState, union } from "@editor-components/core";
import { defineExtensionsMarkdown } from "@editor-components/extensions/markdown";
import { defineCodeBlockMarkdown } from "@editor-components/code-block/markdown";
import { expect, test } from "vitest";
import { type Markdown, markdownOf, streamMarkdown } from "../src";
import { markdown } from "./setup";

const flat = markdownOf(createState(union(defineBasicExtension({ lists: "flat" }), defineExtensionsMarkdown(), defineCodeBlockMarkdown())));

const blocks = [
  "Para with **bold** and *it* and `code`.",
  "# Heading",
  "## Heading *two*",
  "- a\n- b",
  "- a\n  - nested\n- b",
  "1. one\n2. two",
  "3. three\n4. four",
  "1) paren",
  "- [ ] task\n- [x] done",
  "> quote\n> more",
  "> - in quote",
  "```ts\nconst a = 1;\n```",
  "~~~\nplain\n~~~",
  "---",
  "Line one\nline two",
  "| a | b |\n| - | - |\n| 1 | 2 |",
  "$$\nx^2\n$$",
  "* star item",
  "+ plus item",
  "Setext\n===",
  "    indented code",
  "<div>html</div>",
];

/**
 * At each point where the text so far ends a block with a blank line (nothing unfinished, no open
 * fence), the stream's document is what `parse` reads of the text so far.
 */
function check(md: Markdown, seed: number) {
  let s = seed;
  const rand = (n: number) => ((s = (s * 1103515245 + 12345) % 2147483648), s % n);
  for (let run = 0; run < 150; run++) {
    const parts = Array.from({ length: 2 + rand(5) }, () => blocks[rand(blocks.length)]!);
    const source = parts.map((p) => `${p}\n\n`).join("");
    const stream = streamMarkdown(md);
    let at = 0;
    while (at < source.length) {
      const size = 1 + rand(7);
      stream.push(source.slice(at, at + size));
      at += size;
      const sofar = source.slice(0, Math.min(at, source.length));
      if (sofar.endsWith("\n\n")) {
        expect(stream.doc.toJSON(), `run ${run}: ${JSON.stringify(sofar)}`).toEqual(md.parse(sofar).toJSON());
      }
    }
    expect(stream.done().toJSON()).toEqual(md.parse(source).toJSON());
  }
}

test("streamed, every finished prefix reads as parse reads it (nested lists)", () => check(markdown, 3));
test("streamed, every finished prefix reads as parse reads it (flat lists)", () => check(flat, 11));
