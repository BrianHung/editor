import { defineAutocomplete } from "@editor-components/autocomplete";
import { defineBasicExtension } from "@editor-components/basic";
import { defineBlockHandle } from "@editor-components/block-handle";
import { defineBlockIds } from "@editor-components/block-ids";
import { defineBlockSelection } from "@editor-components/block-selection";
import { defineCharacterCount } from "@editor-components/character-count";
import { defineCodeBlock } from "@editor-components/code-block";
import { defineColumns } from "@editor-components/columns";
import { defineComments } from "@editor-components/comments";
import { union } from "@editor-components/core";
import { defineEmbed } from "@editor-components/embed";
import { defineEmoji } from "@editor-components/emoji";
import { defineFind, openFindWith } from "@editor-components/find";
import { defineLinkPopover } from "@editor-components/link-popover";
import { defineMath } from "@editor-components/math";
import { defineMentions } from "@editor-components/mentions";
import { defineMermaid } from "@editor-components/mermaid";
import { defineReview, defineSuggestions } from "@editor-components/review";
import { defineTable } from "@editor-components/table";
import { defineTableOfContents } from "@editor-components/toc";
import { defineBubbleMenu } from "@editor-components/toolbar";
import { afterEach, expect, test } from "vitest";
import { setup } from "../src";

// Two editors made from one extension share its plugin objects, and a factory's plugin is each
// editor's own. Either way, what one editor does must not show in the other.

const extension = union(
  defineBasicExtension(),
  defineAutocomplete(),
  defineBlockHandle(),
  defineBlockIds(),
  defineBlockSelection({ marquee: false }),
  defineCharacterCount({ limit: 40 }),
  defineCodeBlock(),
  defineColumns(),
  defineComments(),
  defineEmbed(),
  defineEmoji(),
  defineFind(),
  defineLinkPopover(),
  defineMath(),
  defineMentions(),
  defineMermaid(),
  defineReview(),
  defineSuggestions(),
  defineTable(),
  defineTableOfContents(),
  defineBubbleMenu(),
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
