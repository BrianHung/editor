// @vitest-environment jsdom
import { type Extension, union } from "@editor-components/core";
import { defineDoc } from "@editor-components/extensions/doc";
import { defineParagraph } from "@editor-components/extensions/paragraph";
import { defineText } from "@editor-components/extensions/text";
import { setup } from "@editor-components/test-utils";
import { afterEach, expect, test } from "vitest";
import { defineCodeBlock, leaveCodeOnClosingFence, leaveCodeOnTripleEnter } from "../src";

let current: ReturnType<typeof setup> | undefined;
afterEach(() => current?.destroy());
const plain = (way: Extension) => (current = setup(union(defineDoc(), defineText(), defineParagraph(), defineCodeBlock(), way)));

// Enter keeps the line's indent, so in indented code the blank lines are "  ", never "\n\n":
// triple Enter never leaves.
test("leaveCodeOnTripleEnter() leaves indented code too", () => {
  const { type, press, doc } = plain(leaveCodeOnTripleEnter());
  type("```a");
  press("Enter");
  type("  b");
  press("Enter");
  press("Enter");
  press("Enter");
  type("c");
  expect(doc()).toBe('doc(code_block("a\\n  b"), paragraph("c"))');
});

// Likewise a closing fence typed on an auto-indented line (Markdown allows up to three spaces).
test("leaveCodeOnClosingFence() leaves on a fence typed on an indented line", () => {
  const { type, press, doc } = plain(leaveCodeOnClosingFence());
  type("```a");
  press("Enter");
  type("  b");
  press("Enter");
  type("```");
  press("Enter");
  type("c");
  expect(doc()).toBe('doc(code_block("a\\n  b"), paragraph("c"))');
});
