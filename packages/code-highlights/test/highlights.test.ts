import { createState, union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/extensions/basic";
import * as highlights from "@pierre/highlights";
import type { EditorState } from "prosemirror-state";
import type { Decoration, DecorationSet } from "prosemirror-view";
import { expect, test } from "vitest";
import { cssVariablesTheme, defineCodeHighlights } from "../src";

const extension = union(defineBasicExtension(), defineCodeHighlights({ highlights }));

function stateWith(code: string, language: string, withExtension = extension) {
  const content = {
    type: "doc",
    content: [
      { type: "paragraph", content: [{ type: "text", text: "Intro" }] },
      { type: "code_block", attrs: { language }, content: code ? [{ type: "text", text: code }] : [] },
    ],
  };
  return createState(withExtension, { content });
}

type Deco = Decoration & { type: { attrs: { "data-code-token"?: string; style?: string } } };
const decorationsOf = (state: EditorState) =>
  state.plugins.flatMap((p) => (p.props.decorations?.call(p, state) as DecorationSet | null)?.find() ?? []) as Deco[];
const tokens = (state: EditorState) =>
  decorationsOf(state)
    .filter((d) => "data-code-token" in d.type.attrs)
    .map((d) => [d.from, d.to, d.type.attrs.style])
    .sort((a, b) => (a[0] as number) - (b[0] as number));
const blockStart = 8; // after "Intro" and the code block's opening

const code = 'const s = "😀👩‍👩‍👧 𝒳";\nlet n = 1; // ✅\n\nn++;';

test("tokens cover the code exactly, astral characters and blank lines included, colored for both schemes", () => {
  const state = stateWith(code, "typescript");
  const spans = tokens(state);
  expect(spans.length).toBeGreaterThan(6);
  for (const [from, to] of spans) expect(state.doc.textBetween(from as number, to as number)).not.toContain("\n");
  expect(spans.find(([from]) => from === blockStart + code.indexOf("//"))).toBeDefined();
  const keyword = spans.find(([from, to]) => state.doc.textBetween(from as number, to as number).trim() === "let");
  expect(keyword?.[2]).toMatch(/^color:light-dark\(#[0-9a-f]+, #[0-9a-f]+\)/);
  const root = decorationsOf(state).find((d) => d.type.attrs.style?.includes("--editor-code-theme-background"));
  expect(root?.type.attrs.style).toMatch(/light-dark/);
});

test("after any edit, the highlighting is what highlighting the new text from scratch gives", () => {
  let state = stateWith("function f(a: string) {\n  return a;\n}\n\nconst b = 2;", "typescript");
  const text = () => state.doc.child(1).textContent;
  const at = (needle: string) => blockStart + text().indexOf(needle);
  const edits: ((s: EditorState) => EditorState)[] = [
    (s) => s.apply(s.tr.insertText("/* ", at("return"))), // opens a comment over the rest
    (s) => s.apply(s.tr.insertText("xyz", at("a;"))),
    (s) => s.apply(s.tr.insertText(" */", at("}"))), // and closes it
    (s) => s.apply(s.tr.insertText("\n", at("const"))),
    (s) => s.apply(s.tr.delete(at("/* "), at("/* ") + 3)),
    (s) => s.apply(s.tr.insertText("`${", blockStart)), // an unclosed template
    (s) => s.apply(s.tr.setNodeAttribute(blockStart - 1, "language", "python")),
  ];
  for (const edit of edits) {
    state = edit(state);
    expect(tokens(state)).toEqual(tokens(stateWith(text(), state.doc.child(1).attrs.language)));
  }
});

test("a block with no language, or one Pierre has no lexer for, stays plain", () => {
  expect(decorationsOf(stateWith("const a = 1;", ""))).toEqual([]);
  expect(decorationsOf(stateWith("const a = 1;", "not-a-language"))).toEqual([]);
  const typed = stateWith("const a = 1;", "typescript");
  const plain = typed.apply(typed.tr.setNodeAttribute(blockStart - 1, "language", ""));
  expect(decorationsOf(plain)).toEqual([]);
});

test("with the CSS-variables theme, each token reads its --editor-code-* variable, falling back to a color", () => {
  const css = union(defineBasicExtension(), defineCodeHighlights({ highlights, options: { theme: cssVariablesTheme } }));
  const state = stateWith('const s = "a"; // b', "typescript", css);
  const style = (text: string) => tokens(state).find(([from, to]) => state.doc.textBetween(from as number, to as number).trim() === text)?.[2];
  expect(style("const")).toMatch(/^color:var\(--editor-code-keyword, light-dark\(#[0-9a-f]+, #[0-9a-f]+\)\)$/);
  expect(style('"a"')).toMatch(/^color:var\(--editor-code-string, /);
  expect(style("// b")).toMatch(/^color:var\(--editor-code-comment, /);
});

test("replacing code with text that is partly the same keeps every line colored", () => {
  const before = "const a = 1;\nconst b = 2;\nconst c = 3;";
  const after = "const a = 1;\nconst b = 2;\nconst c = 4;";
  const state = stateWith(before, "typescript");
  const block = state.doc.lastChild!;
  const replaced = state.apply(state.tr.replaceWith(blockStart, blockStart + block.content.size, state.schema.text(after)));
  expect(tokens(replaced)).toEqual(tokens(stateWith(after, "typescript")));
  const same = state.apply(state.tr.replaceWith(blockStart, blockStart + block.content.size, state.schema.text(before)));
  expect(tokens(same)).toEqual(tokens(state));
});

test("a binding that replaces the whole document on a remote keystroke (y-prosemirror) keeps the highlighting it didn't touch", () => {
  const before = stateWith("const a = 1;\nlet b = 2;", "typescript");
  // Another peer typed in the paragraph before the code; the binding writes the whole document it now has.
  const typed = before.apply(before.tr.insertText("!", 3)).doc;
  const after = before.apply(before.tr.replaceWith(0, before.doc.content.size, typed.content));
  expect(tokens(after)).toEqual(
    tokens(stateWith("const a = 1;\nlet b = 2;", "typescript")).map(([from, to, style]) => [(from as number) + 1, (to as number) + 1, style]),
  );
  // Mapped, not drawn again: the same decorations, one position on.
  const kept = new Set(decorationsOf(before).map((d) => d.type));
  expect(
    decorationsOf(after)
      .filter((d) => "data-code-token" in d.type.attrs)
      .every((d) => kept.has(d.type)),
  ).toBe(true);
});
