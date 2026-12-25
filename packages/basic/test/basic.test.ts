import { createState } from "@editor-components/core";
import { blockTypesOf } from "@editor-components/extensions/block-types";
import { setup } from "@editor-components/test-utils";
import { expect, test } from "vitest";
import { basicSetup } from "../src";

test("nested lists, with code blocks", () => {
  const nodes = Object.keys(createState(basicSetup()).schema.nodes);
  expect(nodes).toEqual(expect.arrayContaining(["paragraph", "heading", "bullet_list", "list_item", "checklist_item", "toggle_list", "code_block"]));
  expect(nodes).not.toContain("list");
});

test("each feature takes its options or false, as one setup", () => {
  const setupWith = basicSetup({ codeBlock: false, heading: { levels: 2 }, flatList: true, blockquote: { trigger: ">" }, placeholder: "Write…" });
  const { view, type } = setup(setupWith, "<p></p>");
  const nodes = Object.keys(view.state.schema.nodes);
  expect(nodes).not.toContain("code_block");
  expect(nodes).toContain("list");
  expect(nodes).not.toContain("bullet_list");
  expect(blockTypesOf(view.state).filter((block) => block.node === "heading")).toHaveLength(2);
  expect(view.dom.getAttribute("aria-placeholder")).toBe("Write…");
  // `> ` is the quote's, so it makes no toggle.
  type("> ");
  expect(view.state.doc.firstChild?.type.name).toBe("blockquote");
});
