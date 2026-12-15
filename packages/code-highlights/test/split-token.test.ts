import { defineBasicExtension } from "@editor-components/basic";
import { createState, union } from "@editor-components/core";
import * as highlights from "@pierre/highlights";
import type { EditorState } from "prosemirror-state";
import type { Decoration, DecorationSet } from "prosemirror-view";
import { expect, test } from "vitest";
import { defineCodeHighlights } from "../src";

const extension = union(defineBasicExtension(), defineCodeHighlights({ highlights }));
type Deco = Decoration & { type: { attrs: Record<string, string> } };
const decorationsOf = (state: EditorState) =>
  state.plugins.flatMap((p) => (p.props.decorations?.call(p, state) as DecorationSet | null)?.find() ?? []) as Deco[];
const doc = {
  type: "doc",
  content: [{ type: "code_block", attrs: { language: "typescript" }, content: [{ type: "text", text: "const longName = 1;" }] }],
};

test("a split block's first half made a paragraph keeps no code colour", () => {
  const state = createState(extension, { content: doc });
  const tr = state.tr.split(10);
  tr.setBlockType(1, 1, state.schema.nodes.paragraph!);
  const next = state.apply(tr);
  expect(next.doc.child(0).type.name).toBe("paragraph");
  const inParagraph = decorationsOf(next).filter((d) => d.from < next.doc.child(0).nodeSize - 1);
  expect(inParagraph.map((d) => `${d.from}-${d.to}`)).toEqual([]);
});
