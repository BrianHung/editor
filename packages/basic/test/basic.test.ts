import { createState, type NodesOf } from "@editor-components/core";
import { expect, expectTypeOf, test } from "vitest";
import { basicSetup } from "../src";

const nodes = (options?: Parameters<typeof basicSetup>[0]) => Object.keys(createState(basicSetup(options)).schema.nodes);

test("nested lists by default, with code blocks", () => {
  expect(nodes()).toEqual(expect.arrayContaining(["paragraph", "heading", "bullet_list", "list_item", "checklist_item", "toggle_list", "code_block"]));
  expect(nodes()).not.toContain("list");
});

test("lists: flat has one list node per item instead", () => {
  expect(nodes({ lists: "flat" })).toEqual(expect.arrayContaining(["list", "code_block"]));
  expect(nodes({ lists: "flat" })).not.toContain("bullet_list");
});

test("its type names the nodes of the lists it was given", () => {
  expectTypeOf<NodesOf<ReturnType<typeof flat>>>().toExtend<string>();
  expectTypeOf<"list">().toExtend<NodesOf<ReturnType<typeof flat>>>();
  expectTypeOf<"bullet_list">().not.toExtend<NodesOf<ReturnType<typeof flat>>>();
  expectTypeOf<"bullet_list">().toExtend<NodesOf<ReturnType<typeof nested>>>();
  expectTypeOf<"list">().not.toExtend<NodesOf<ReturnType<typeof nested>>>();
});
const flat = () => basicSetup({ lists: "flat" });
const nested = () => basicSetup();
