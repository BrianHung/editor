import { expect, test } from "vitest";
import { createState } from "@editor-components/core";
import { fuzz } from "./kit";
import { executePage, generatePage, pageExtension, START } from "./page";

test("the fuzzer's page starts with one of each block", () => {
  const { doc } = createState(pageExtension, { content: START });
  const types = new Set<string>();
  doc.descendants((node) => void types.add(node.type.name === "list" ? `list:${node.attrs.kind}` : node.type.name));
  expect([...types].sort()).toMatchInlineSnapshot(`
    [
      "blockquote",
      "callout",
      "code_block",
      "column",
      "column_list",
      "heading",
      "horizontal_rule",
      "list:bullet",
      "list:ordered",
      "list:plain",
      "list:task",
      "list:toggle",
      "math_inline",
      "paragraph",
      "table",
      "table_cell",
      "table_header",
      "table_row",
      "text",
      "title",
      "toggle_heading",
    ]
  `);
});

fuzz("a Notion page keeps its invariants through random edits", { runs: 300, generate: generatePage, execute: executePage, timeout: 180_000 });
