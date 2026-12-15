// @vitest-environment jsdom
import { defineBasicExtension } from "@editor-components/basic";
import { createState, union } from "@editor-components/core";
import * as highlights from "@pierre/highlights";
import type { EditorState } from "prosemirror-state";
import type { DecorationSet } from "prosemirror-view";
import { expect, test } from "vitest";
import { defineCodeHighlights } from "../src";

const extension = union(defineBasicExtension(), defineCodeHighlights({ highlights }));
const tokens = (state: EditorState) =>
  state.plugins.flatMap(
    (p) => (p.props.decorations?.call(p, state) as DecorationSet | null)?.find(undefined, undefined, (spec) => spec.highlights === "token") ?? [],
  );
const block = (language: string, text: string) => ({ type: "doc", content: [{ type: "code_block", attrs: { language }, content: [{ type: "text", text }] }] });
// Well over 64 tokens: `settle` then rebuilds the set from `find()`, whose decorations are copies,
// so its identity check (`new Set(remove)`) removes none of them.
const code = Array.from({ length: 20 }, (_, i) => `const v${i} = "s" + ${i};`).join("\n");

test("a block of many tokens made plain loses its colours", () => {
  const state = createState(extension, { content: block("typescript", code) });
  expect(tokens(state).length).toBeGreaterThan(64);
  const plain = state.apply(state.tr.setNodeAttribute(0, "language", ""));
  expect(tokens(plain)).toEqual([]);
});

test("a block of many tokens put in another language has only that language's tokens", () => {
  const state = createState(extension, { content: block("typescript", code) });
  const python = state.apply(state.tr.setNodeAttribute(0, "language", "python"));
  const fresh = createState(extension, { content: python.doc.toJSON() });
  expect(tokens(python).length).toBe(tokens(fresh).length);
});
