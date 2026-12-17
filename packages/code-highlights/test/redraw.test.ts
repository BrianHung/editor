import { basicSetup } from "@editor-components/basic";
import { codeBlockToParagraph, setCodeCaption, setCodeLanguage } from "@editor-components/code-block";
import { type Command, createState, union } from "@editor-components/core";
import { math } from "@editor-components/math";
import { collabPeers } from "@editor-components/test-utils";
import * as highlights from "@pierre/highlights";
import { redo, undo } from "@editor-components/core";
import { type EditorState, TextSelection } from "prosemirror-state";
import type { Decoration, DecorationSet } from "prosemirror-view";
import { describe, expect, test } from "vitest";
import { codeHighlights } from "../src";

const extension = union(basicSetup(), math(), codeHighlights({ highlights }));
type Deco = Decoration & { type: { attrs: Record<string, string> } };
const decorationsOf = (state: EditorState) =>
  state.plugins.flatMap((p) => (p.props.decorations?.call(p, state) as DecorationSet | null)?.find() ?? []) as Deco[];
/** The highlights drawn: each token and each block's root, by where it is and its style. */
const drawn = (state: EditorState) =>
  decorationsOf(state)
    .filter((d) => "data-code-token" in d.type.attrs || /theme/.test(d.type.attrs.style ?? ""))
    .map((d) => `${d.from}-${d.to}:${d.type.attrs.style}`)
    .sort()
    .join("|");
/** What a state with the same document highlights from scratch. */
const fresh = (state: EditorState) => drawn(createState(extension, { content: state.doc.toJSON() }));
const run = (state: EditorState, command: Command) => {
  let out = state;
  command(state, (tr) => (out = state.apply(tr)));
  return out;
};
const content = {
  type: "doc",
  content: [
    { type: "paragraph", content: [{ type: "text", text: "Intro" }] },
    { type: "code_block", attrs: { language: "typescript" }, content: [{ type: "text", text: "const a = 1;\nlet s = 'x';" }] },
    { type: "paragraph", content: [{ type: "text", text: "end" }] },
  ],
};
/** Where the code block is, or -1. */
const codeAt = (state: EditorState) => {
  let at = -1;
  state.doc.descendants((node, pos) => {
    if (node.type.spec.code && node.isTextblock) at = pos;
  });
  return at;
};

describe("redrawing code after edits around it", () => {
  test("caption add, remove, undo and redo keep the colours", () => {
    // adding and removing a caption keeps the block's colours, root and all, and so do undo and redo
    let state = createState(extension, { content });
    const root = /--editor-code-theme|light-dark/;
    const hasRoot = (s: EditorState) => decorationsOf(s).some((d) => d.from === codeAt(s) && root.test(d.type.attrs.style ?? ""));
    expect(hasRoot(state)).toBe(true);
    state = run(state, setCodeCaption("A caption", codeAt(state)));
    expect(state.doc.child(1).type.name).toBe("code_figure");
    expect(hasRoot(state)).toBe(true);
    expect(drawn(state)).toBe(fresh(state));
    state = run(state, setCodeCaption(null, codeAt(state)));
    expect(hasRoot(state)).toBe(true);
    expect(drawn(state)).toBe(fresh(state));
    state = run(state, undo);
    expect(drawn(state)).toBe(fresh(state));
    state = run(state, redo);
    expect(drawn(state)).toBe(fresh(state));
  });

  test("code turned into an equation drops its colours", () => {
    // a code block turned into an equation drops its colours, as a block with no language is plain
    let state = createState(extension, { content });
    const at = codeAt(state);
    state = state.apply(state.tr.setBlockType(at + 1, at + 1, state.schema.nodes.math_block!));
    expect(decorationsOf(state).filter((d) => "data-code-token" in d.type.attrs)).toEqual([]);
    expect(drawn(state)).toBe(fresh(state));
  });

  test("random changes draw what a fresh state draws", () => {
    // random language, caption, type, undo and redo changes draw what a fresh state draws
    let seed = 3;
    const random = (n: number) => {
      seed = (seed * 1103515245 + 12345) % 2 ** 31;
      return Math.floor((seed / 2 ** 31) * n);
    };
    for (let round = 0; round < 40; round++) {
      let state = createState(extension, { content });
      const done: string[] = [];
      for (let i = 0; i < 25; i++) {
        const at = codeAt(state);
        const node = at >= 0 ? state.doc.nodeAt(at)! : null;
        const choice = random(9);
        done.push(String(choice));
        if (!node) state = run(state, undo);
        else if (choice === 0) state = run(state, setCodeLanguage(["typescript", "python", "", "nonsense", "json"][random(5)]!, at));
        else if (choice === 1) state = run(state, setCodeCaption(random(2) ? "c" : null, at));
        else if (choice === 2) state = run(state.apply(state.tr.setSelection(TextSelection.create(state.doc, at + 1))), codeBlockToParagraph);
        else if (choice === 3) state = run(state, undo);
        else if (choice === 4) state = run(state, redo);
        else if (choice === 5) state = state.apply(state.tr.insertText(["/*", "*/", "\n", "x", "'"][random(5)]!, at + 1 + random(node.content.size + 1)));
        else if (choice === 6) {
          const from = at + 1 + random(node.content.size + 1);
          state = state.apply(state.tr.delete(from, Math.min(at + 1 + node.content.size, from + random(4))));
        } else if (choice === 7) state = state.apply(state.tr.setBlockType(at + 1, at + 1, state.schema.nodes.math_block!));
        else {
          let paragraph = -1;
          state.doc.descendants((n, pos) => void (n.type.name === "paragraph" && (paragraph = pos)));
          if (paragraph >= 0)
            state = state.apply(state.tr.setBlockType(paragraph + 1, paragraph + 1, state.schema.nodes.code_block!, { language: "typescript" }));
        }
        expect(drawn(state), `round ${round}: ${done.join(",")}`).toBe(fresh(state));
      }
    }
  });

  test("a caption during peer typing draws as a fresh state", () => {
    // with prosemirror-collab, a caption added while a peer types in the code: both peers draw what a fresh state draws
    const {
      peers: [a, b],
      sync,
    } = collabPeers(content, { a: extension, b: extension });
    a!.edit((state) => {
      let made = state.tr;
      setCodeCaption("Caption", codeAt(state))(state, (tr) => (made = tr));
      return made;
    });
    b!.edit((state) => state.tr.insertText("let b = 2;\n", codeAt(state) + 1));
    sync();
    expect(a!.state.doc.toJSON()).toEqual(b!.state.doc.toJSON());
    for (const peer of [a!, b!]) expect(drawn(peer.state)).toBe(fresh(peer.state));
  });
});

test("an edit after a leading blank line is at line 0, column 0", async () => {
  // an edit at the start of code that starts with a blank line is at line 0, column 0
  const { editBetween } = await import("../src/lines");
  expect(editBetween("\nabc", "x\nabc")).toEqual({ range: { start: { line: 0, character: 0 }, end: { line: 0, character: 0 } }, newText: "x" });
});
