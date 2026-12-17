import { createState } from "@editor-components/core";
import { expect, test } from "vitest";
import { basicSetup } from "../src";

test("nested lists, with code blocks", () => {
  const nodes = Object.keys(createState(basicSetup()).schema.nodes);
  expect(nodes).toEqual(expect.arrayContaining(["paragraph", "heading", "bullet_list", "list_item", "checklist_item", "toggle_list", "code_block"]));
  expect(nodes).not.toContain("list");
});
