import { createState, union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/extensions/basic";
import * as highlights from "@pierre/highlights";
import type { EditorState } from "prosemirror-state";
import { expect, test } from "vitest";
import { defineCodeHighlights } from "../src";

test("typing in a document of 500 code blocks costs about what it does in one", () => {
  const lines = Array.from({ length: 20 }, (_, i) => `const value${i} = compute(${i}, "text"); // line ${i}`).join("\n");
  const blocks = Array.from({ length: 500 }, () => ({ type: "code_block", attrs: { language: "typescript" }, content: [{ type: "text", text: lines }] }));
  let state: EditorState = createState(union(defineBasicExtension(), defineCodeHighlights({ highlights })), { content: { type: "doc", content: blocks } });
  // In the middle of the 250th block.
  let at = 1;
  for (let i = 0; i < 250; i++) at += state.doc.child(i).nodeSize;
  at += 40;
  const start = performance.now();
  for (let i = 0; i < 50; i++) state = state.apply(state.tr.insertText("x", at + i));
  const perKey = (performance.now() - start) / 50;
  // Walking every block and comparing its text took about 0.8 ms a key on a laptop (1.4 ms with 2,000
  // blocks), and this about 0.3 ms (0.6 ms); the budget leaves room for a slow machine.
  expect(perKey).toBeLessThan(5);
}, 60_000);
