import { createState, union } from "@editor-components/core";
import { basicSetup } from "@editor-components/basic";
import * as highlights from "@pierre/highlights";
import type { EditorState } from "prosemirror-state";
import type { Decoration, DecorationSet } from "prosemirror-view";
import { expect, test } from "vitest";
import { cssVariablesTheme, codeHighlights } from "../src";

const extension = union(basicSetup(), codeHighlights({ highlighter: highlights }));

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

test("tokens cover the code exactly and color both schemes", () => {
  // tokens cover the code exactly, astral characters and blank lines included, colored for both schemes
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

test("highlighting after any edit matches a fresh highlight", () => {
  // after any edit, the highlighting is what highlighting the new text from scratch gives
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

test("a block with no known lexer stays plain", () => {
  expect(decorationsOf(stateWith("const a = 1;", ""))).toEqual([]);
  expect(decorationsOf(stateWith("const a = 1;", "not-a-language"))).toEqual([]);
  const typed = stateWith("const a = 1;", "typescript");
  const plain = typed.apply(typed.tr.setNodeAttribute(blockStart - 1, "language", ""));
  expect(decorationsOf(plain)).toEqual([]);
});

test("the CSS-variables theme reads --editor-code-* variables", () => {
  // with the CSS-variables theme, each token reads its --editor-code-* variable, falling back to a color
  const css = union(basicSetup(), codeHighlights({ highlighter: highlights, theme: cssVariablesTheme }));
  const state = stateWith('const s = "a"; // b', "typescript", css);
  const style = (text: string) => tokens(state).find(([from, to]) => state.doc.textBetween(from as number, to as number).trim() === text)?.[2];
  expect(style("const")).toMatch(/^color:var\(--editor-code-keyword, light-dark\(#[0-9a-f]+, #[0-9a-f]+\)\);/);
  expect(style('"a"')).toMatch(/^color:var\(--editor-code-string, /);
  expect(style("// b")).toMatch(/^color:var\(--editor-code-comment, /);
  // Each token's font style is a variable too, as its color: italic comments are a style's choice.
  expect(style("// b")).toMatch(/;font-style:var\(--editor-code-comment-font-style, inherit\)$/);
  expect(style("const")).toMatch(/;font-style:var\(--editor-code-keyword-font-style, inherit\)$/);
});

test("the CSS-variables theme reads class, then type variables", () => {
  // with the CSS-variables theme, a class named or made reads --editor-code-class, then the type's; other names the type's
  const css = union(basicSetup(), codeHighlights({ highlighter: highlights, theme: cssVariablesTheme }));
  const state = stateWith("class Foo {}\nconst n = Math.max(1, 2);", "typescript", css);
  const style = (text: string) => tokens(state).find(([from, to]) => state.doc.textBetween(from as number, to as number).trim() === text)?.[2];
  expect(style("Foo")).toMatch(/^color:var\(--editor-code-class, var\(--editor-code-type, light-dark\(/);
  expect(style("Math")).toMatch(/^color:var\(--editor-code-type, /);
});

test("a light and a dark theme color each token with light-dark()", () => {
  const paired = union(basicSetup(), codeHighlights({ highlighter: highlights, theme: { light: highlights.githubLight, dark: highlights.githubDark } }));
  const state = stateWith("const s = 1;", "typescript", paired);
  const style = tokens(state).find(([from, to]) => state.doc.textBetween(from as number, to as number).trim() === "const")?.[2];
  expect(style).toMatch(/^color:light-dark\(#[0-9a-fA-F]+, ?#[0-9a-fA-F]+\)/);
});

test("partly replaced code keeps every line colored", () => {
  const before = "const a = 1;\nconst b = 2;\nconst c = 3;";
  const after = "const a = 1;\nconst b = 2;\nconst c = 4;";
  const state = stateWith(before, "typescript");
  const block = state.doc.lastChild!;
  const replaced = state.apply(state.tr.replaceWith(blockStart, blockStart + block.content.size, state.schema.text(after)));
  expect(tokens(replaced)).toEqual(tokens(stateWith(after, "typescript")));
  const same = state.apply(state.tr.replaceWith(blockStart, blockStart + block.content.size, state.schema.text(before)));
  expect(tokens(same)).toEqual(tokens(state));
});

test("whole-document remote replacement keeps highlighting", () => {
  // a binding that replaces the whole document on a remote keystroke (y-prosemirror) keeps the highlighting it didn't touch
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

test("tokenizers are a cache: reused states highlight fresh", () => {
  // a state used twice, or left behind, highlights as one made from scratch: the tokenizers are a cache, never its state
  const start = stateWith("const a = 1;\nlet b = 2;", "typescript");
  const at = (state: EditorState, needle: string) => blockStart + state.doc.child(1).textContent.indexOf(needle);
  const fresh = (state: EditorState) => tokens(stateWith(state.doc.child(1).textContent, "typescript"));
  // The same edit to the same state twice (a dry run, then the real one).
  const once = start.apply(start.tr.insertText("/* ", at(start, "let")));
  const twice = start.apply(start.tr.insertText("/* ", at(start, "let")));
  expect(tokens(once)).toEqual(fresh(once));
  expect(tokens(twice)).toEqual(fresh(twice));
  // Another edit to the state the first two left behind, and each branch edited on.
  const other = start.apply(start.tr.insertText('"', at(start, "1")));
  expect(tokens(other)).toEqual(fresh(other));
  for (let state of [once, twice, other]) {
    state = state.apply(state.tr.insertText(" */", at(state, "2")));
    expect(tokens(state)).toEqual(fresh(state));
  }
});

test("an edit re-tokenizes only the lines it changed", () => {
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
  const counting = union(basicSetup(), codeHighlights({ highlighter: { ...highlights, LiveTokenizer: Counting } }));
  const code = Array.from({ length: 10 }, (_, i) => `const v${i} = ${i};`).join("\n");
  const block = { type: "code_block", attrs: { language: "typescript" }, content: [{ type: "text", text: code }] };
  let state = createState(counting, { content: { type: "doc", content: [block, { type: "paragraph" }, block, block] } });
  expect(made).toBe(3);
  made = lines = 0;
  // In the second block's fourth line.
  const at = state.doc.child(0).nodeSize + state.doc.child(1).nodeSize + 1 + code.indexOf("v3") + 2;
  state = state.apply(state.tr.insertText("x", at));
  expect([made, edits, lines]).toEqual([0, 1, 1]);
  // Typing in the paragraph touches no code at all.
  state = state.apply(state.tr.insertText("Hi", state.doc.child(0).nodeSize + 1));
  expect([made, edits, lines]).toEqual([0, 1, 1]);
});

test("whole-document replace inside code redraws as fresh", () => {
  // a whole-document replace that edits inside the code (y-prosemirror) redraws it as from scratch
  const before = stateWith("const a = 1;\nlet b = 2;", "typescript");
  const typed = before.apply(before.tr.insertText("/* ", blockStart + "const a = 1;\n".length)).doc;
  const after = before.apply(before.tr.replaceWith(0, before.doc.content.size, typed.content));
  expect(tokens(after)).toEqual(tokens(stateWith("const a = 1;\n/* let b = 2;", "typescript")));
});

test("a code block turned into a paragraph loses its colours", () => {
  let state = stateWith("const a = 1;", "typescript");
  expect(decorationsOf(state).length).toBeGreaterThan(0);
  state = state.apply(state.tr.setBlockType(blockStart, blockStart, state.schema.nodes.paragraph!));
  expect(state.doc.child(1).type.name).toBe("paragraph");
  expect(decorationsOf(state)).toEqual([]);
  // And back: highlighted as from scratch.
  state = state.apply(state.tr.setBlockType(blockStart, blockStart, state.schema.nodes.code_block!, { language: "typescript" }));
  expect(tokens(state)).toEqual(tokens(stateWith("const a = 1;", "typescript")));
});

test("guessLanguage highlights by content, language left empty", () => {
  // guessLanguage highlights a block without a language as what its code looks like, leaving its language empty, and follows the code
  const guessing = union(basicSetup(), codeHighlights({ highlighter: highlights, guessLanguage: (code) => (/\bconst\b/.test(code) ? "javascript" : null) }));
  let state = stateWith("x = 1", "", guessing);
  expect(tokens(state)).toEqual([]);
  state = state.apply(state.tr.insertText("const ", blockStart));
  expect(tokens(state).length).toBeGreaterThan(0);
  expect(state.doc.child(1).attrs.language).toBe("");
  // A block that names its language is highlighted in it, whatever the guess.
  expect(tokens(stateWith("x = 1", "python", guessing)).length).toBeGreaterThan(0);
  // Without the option, a block without a language stays plain.
  expect(tokens(stateWith("const a = 1", ""))).toEqual([]);
});
