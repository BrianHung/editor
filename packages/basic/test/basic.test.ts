import { createState } from "@editor-components/core";
import { expect, test } from "vitest";
import { defineBasicExtension } from "../src";

const nodes = (options?: Parameters<typeof defineBasicExtension>[0]) => Object.keys(createState(defineBasicExtension(options)).schema.nodes);

test("nested lists by default, with code blocks", () => {
  expect(nodes()).toEqual(expect.arrayContaining(["paragraph", "heading", "bullet_list", "list_item", "checklist_item", "toggle_list", "code_block"]));
  expect(nodes()).not.toContain("list");
});

test("lists: flat has one list node per item instead", () => {
  expect(nodes({ lists: "flat" })).toEqual(expect.arrayContaining(["list", "code_block"]));
  expect(nodes({ lists: "flat" })).not.toContain("bullet_list");
});
