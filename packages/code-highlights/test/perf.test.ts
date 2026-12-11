import { createState, union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/basic";
import * as highlights from "@pierre/highlights";
import type { EditorState } from "prosemirror-state";
import { expect, test } from "vitest";
import { defineCodeHighlights } from "../src";

test("typing in a document of 500 code blocks does the work of typing in one", () => {
  let made = 0;
  let edits = 0;
  let lines = 0;
  class Counting extends highlights.LiveTokenizer {
    constructor(options: ConstructorParameters<typeof highlights.LiveTokenizer>[0]) {
      super(options);
      made++;
    }
    applyEdits(...args: Parameters<highlights.LiveTokenizer["applyEdits"]>) {
      edits++;
      return super.applyEdits(...args);
    }
    getLineTokens(line: number) {
      lines++;
      return super.getLineTokens(line);
    }
  }
  const text = Array.from({ length: 20 }, (_, i) => `const value${i} = compute(${i}, "text"); // line ${i}`).join("\n");
  const blocks = Array.from({ length: 500 }, () => ({ type: "code_block", attrs: { language: "typescript" }, content: [{ type: "text", text }] }));
  const extension = union(defineBasicExtension(), defineCodeHighlights({ highlights: { ...highlights, LiveTokenizer: Counting } }));
  let state: EditorState = createState(extension, { content: { type: "doc", content: blocks } });
  expect(made).toBe(500);
  made = edits = lines = 0;
  // In the middle of the 250th block.
  let at = 1;
  for (let i = 0; i < 250; i++) at += state.doc.child(i).nodeSize;
  at += 40;
  for (let i = 0; i < 50; i++) state = state.apply(state.tr.insertText("x", at + i));
  expect([made, edits, lines]).toEqual([0, 50, 50]);
}, 60_000);
