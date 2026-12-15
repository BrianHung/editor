// @vitest-environment jsdom
import { union } from "@editor-components/core";
import { defineDoc } from "@editor-components/extensions/doc";
import { defineParagraph } from "@editor-components/extensions/paragraph";
import { defineText } from "@editor-components/extensions/text";
import { setup } from "@editor-components/test-utils";
import { afterEach, expect, test } from "vitest";
import { defineCodeBlock } from "../src";

let current: ReturnType<typeof setup> | undefined;
afterEach(() => current?.destroy());
const plain = (options: Parameters<typeof defineCodeBlock>[0]) =>
  (current = setup(union(defineDoc(), defineText(), defineParagraph(), defineCodeBlock(options))));

// Enter keeps the line's indent, so in indented code the blank lines are "  ", never "\n\n":
// triple Enter never leaves.
test("leaveOnTripleEnter leaves indented code too", () => {
  const { type, press, doc } = plain({ leaveOnTripleEnter: true });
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
test("leaveOnClosingFence leaves on a fence typed on an indented line", () => {
  const { type, press, doc } = plain({ leaveOnClosingFence: true });
  type("```a");
  press("Enter");
  type("  b");
  press("Enter");
  type("```");
  press("Enter");
  type("c");
  expect(doc()).toBe('doc(code_block("a\\n  b"), paragraph("c"))');
});
