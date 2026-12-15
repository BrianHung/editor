import { defineBasicExtension } from "@editor-components/basic";
import { createState, union } from "@editor-components/core";
import { markdownOf } from "@editor-components/markdown";
import type { Node } from "prosemirror-model";
import { expect, test } from "vitest";
import { defineExtensionsMarkdown } from "../src/markdown";

// CommonMark: an ordered list interrupts a paragraph only when it starts at 1, so `- a\n  3. b`
// reads `3. b` as more of `a`'s text.
test("a flat list's nested numbers from 3 survive Markdown", () => {
  const state = createState(union(defineBasicExtension({ lists: "flat" }), defineExtensionsMarkdown()));
  const s = state.schema;
  const P = (t: string) => s.node("paragraph", null, s.text(t));
  const doc = s.node("doc", null, [s.node("list", { kind: "bullet" }, [P("a"), s.node("list", { kind: "ordered", order: 3 }, [P("b")])])]);
  const md = markdownOf(state);
  expect(md.parse(md.serialize(doc)).toString()).toBe(doc.toString());
});

test("a nested numbered list from 3 survives Markdown", () => {
  const state = createState(union(defineBasicExtension(), defineExtensionsMarkdown()));
  const s = state.schema;
  const P = (t: string) => s.node("paragraph", null, s.text(t));
  const li = (...c: Node[]) => s.node("list_item", null, c);
  const doc = s.node("doc", null, [s.node("bullet_list", null, [li(P("a"), s.node("ordered_list", { order: 3 }, [li(P("b"))]))])]);
  const md = markdownOf(state);
  expect(md.parse(md.serialize(doc)).toString()).toBe(doc.toString());
});
