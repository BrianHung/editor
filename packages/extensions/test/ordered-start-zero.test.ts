import { defineBasicExtension } from "@editor-components/basic";
import { createState } from "@editor-components/core";
import { DOMParser, DOMSerializer } from "prosemirror-model";
import { expect, test } from "vitest";

test("a numbered list from 0 keeps its start through HTML", () => {
  const { schema } = createState(defineBasicExtension());
  const list = schema.node("ordered_list", { order: 0 }, [schema.node("list_item", null, [schema.node("paragraph", null, [schema.text("a")])])]);
  const doc = schema.node("doc", null, [list]);
  const dom = document.createElement("div");
  dom.append(DOMSerializer.fromSchema(schema).serializeFragment(doc.content));
  expect(dom.innerHTML).toContain('start="0"');
  expect(DOMParser.fromSchema(schema).parse(dom).firstChild?.attrs.order).toBe(0);
});
