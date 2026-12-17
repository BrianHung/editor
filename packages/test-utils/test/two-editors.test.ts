import { autocompletion } from "@editor-components/autocomplete";
import { basicSetup } from "@editor-components/basic";
import { blockHandle } from "@editor-components/block-handle";
import { blockIds } from "@editor-components/block-ids";
import { blockSelection } from "@editor-components/block-selection";
import { characterCount } from "@editor-components/character-count";
import { codeBlock } from "@editor-components/code-block";
import { columns } from "@editor-components/columns";
import { comments } from "@editor-components/comments";
import { union } from "@editor-components/core";
import { embed } from "@editor-components/embed";
import { emoji } from "@editor-components/emoji";
import { find, openFindWith } from "@editor-components/find";
import { linkPopover } from "@editor-components/link-popover";
import { math } from "@editor-components/math";
import { mentions } from "@editor-components/mentions";
import { mermaid } from "@editor-components/mermaid";
import { review, suggestions } from "@editor-components/review";
import { table } from "@editor-components/table";
import { tableOfContents } from "@editor-components/toc";
import { bubbleMenu } from "@editor-components/toolbar";
import { afterEach, expect, test } from "vitest";
import { setup } from "../src";

// Two editors made from one extension share its plugin objects, and a factory's plugin is each
// editor's own. Either way, what one editor does must not show in the other.

const extension = union(
  basicSetup(),
  autocompletion(),
  blockHandle(),
  blockIds(),
  blockSelection({ marquee: false }),
  characterCount({ limit: 40 }),
  codeBlock(),
  columns(),
  comments(),
  embed(),
  emoji(),
  find(),
  linkPopover(),
  math(),
  mentions(),
  mermaid(),
  review(),
  suggestions(),
  table(),
  tableOfContents(),
  bubbleMenu(),
);

const content = "<h1>Title</h1><p>Some <strong>bold</strong> text.</p><ul><li><p>one</p></li></ul><pre><code>a</code></pre>";

const editors: ReturnType<typeof setup>[] = [];
const editor = () => {
  const made = setup(extension, content);
  editors.push(made);
  return made;
};
afterEach(() => {
  for (const made of editors.splice(0)) made.destroy();
});

test("what one editor does doesn't show in another made from the same extension", () => {
  const a = editor();
  const b = editor();
  const untouched = editor();
  const drawn = b.view.dom.innerHTML;
  a.select(3);
  a.type("x".repeat(50));
  a.press("Enter");
  a.type("- item ");
  a.press("Mod-b");
  openFindWith("one")(a.view.state, a.view.dispatch);
  a.select(1, 6);
  expect(a.doc()).toContain("xxxx");
  expect(b.view.dom.innerHTML).toBe(drawn);
  // The other editor carries on as one that saw nothing.
  for (const made of [b, untouched]) {
    made.select(8);
    made.type("y");
  }
  // Block ids are random, so the two are compared without them.
  const unnamed = (html: string) => html.replace(/ data-block-id="[^"]*"/g, "");
  expect(b.doc()).toBe(untouched.doc());
  expect(unnamed(b.view.dom.innerHTML)).toBe(unnamed(untouched.view.dom.innerHTML));
});
