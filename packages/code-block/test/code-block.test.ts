import { definePlugin, union } from "@editor-components/core";
import { defineBasicExtension, defineDoc, defineParagraph, defineText } from "@editor-components/extensions";
import { Slice } from "prosemirror-model";
import { afterEach, expect, test } from "vitest";
import {
  codeCaptionFocus,
  codeLanguageMenu,
  codeLanguageMenuPlugin,
  defineCodeBlock,
  deleteCodeBlock,
  languageLabel,
  normalizeLanguage,
  setCodeCaption,
  setCodeLanguage,
  toggleCodeCaption,
  toggleCodeLanguageMenu,
  toggleCodeWrap,
} from "../src";
import { setup } from "@editor-components/test-utils";

let current: ReturnType<typeof setup> | undefined;
// The basic set has code blocks, from this package.
const page = (content?: string) => (current = setup(defineBasicExtension(), content));
afterEach(() => current?.destroy());

test("``` makes a code block at once, in the default language", () => {
  const { type, doc, view } = page();
  type("```");
  expect(doc()).toBe("doc(code_block)");
  expect(view.state.doc.firstChild!.attrs.language).toBe("");
  current?.destroy();
  const ts = (current = setup(union(defineDoc(), defineText(), defineParagraph(), defineCodeBlock({ defaultLanguage: () => "ts" }))));
  ts.type("```");
  expect(ts.view.state.doc.firstChild!.attrs.language).toBe("typescript");
});

test("Enter keeps the line's indent; Backspace at the start makes a paragraph, keeping the text", () => {
  const { type, press, doc, select, view } = page("<pre><code>if (a) {</code></pre>");
  select(view.state.doc.firstChild!.nodeSize - 1);
  press("Enter");
  type("  b");
  press("Enter");
  type("c");
  expect(view.state.doc.firstChild!.textContent).toBe("if (a) {\n  b\n  c");
  select(1);
  expect(press("Backspace")).toBe(true);
  // The lines stay lines, as hard breaks.
  expect(doc()).toBe('doc(paragraph("if (a) {", hard_break, "  b", hard_break, "  c"))');
});

test("with leaveOnBlankLines, Enter on a second blank line at the end leaves the block, dropping them", () => {
  const { type, press, doc } = (current = setup(union(defineDoc(), defineText(), defineParagraph(), defineCodeBlock({ leaveOnBlankLines: true }))));
  type("```");
  type("a");
  press("Enter");
  press("Enter");
  expect(doc()).toBe('doc(code_block("a\\n\\n"))');
  press("Enter");
  type("b");
  expect(doc()).toBe('doc(code_block("a"), paragraph("b"))');
});

test("HTML from GitHub, GitLab, highlighters and VS Code keeps its language", () => {
  const { view } = page(
    [
      '<div class="highlight highlight-source-rust"><pre>fn main() {}</pre></div>',
      '<pre class="code highlight" lang="python"><code>x = 1</code></pre>',
      '<pre><code class="language-js">let a</code></pre>',
      '<pre class="lang-sh">ls</pre>',
      "<pre>plain</pre>",
    ].join(""),
  );
  const langs: string[] = [];
  view.state.doc.forEach((n) => {
    langs.push(`${n.type.name}:${n.attrs.language}:${n.textContent}`);
  });
  expect(langs).toEqual(["code_block:rust:fn main() {}", "code_block:python:x = 1", "code_block:javascript:let a", "code_block:bash:ls", "code_block::plain"]);
});

test("a paste from VS Code becomes a code block in its language; inside code it stays text", () => {
  const { view, doc } = page("<p></p>");
  const paste = (data: Record<string, string>) => {
    const clipboardData = { getData: (t: string) => data[t] ?? "" };
    const event = Object.assign(new Event("paste"), { clipboardData }) as unknown as ClipboardEvent;
    return view.someProp("handlePaste", (f) => f(view, event, Slice.empty));
  };
  expect(paste({ "vscode-editor-data": JSON.stringify({ mode: "typescriptreact" }), "text/plain": "const a = 1;\r\nconst b = 2;" })).toBe(true);
  expect(doc()).toBe('doc(code_block("const a = 1;\\nconst b = 2;"))');
  expect(view.state.doc.firstChild!.attrs.language).toBe("tsx");
  expect(paste({ "vscode-editor-data": JSON.stringify({ mode: "python" }), "text/plain": "x" })).toBeFalsy();
  expect(paste({ "text/plain": "x" })).toBeFalsy();
});

test("setCodeLanguage sets a block's language, normalized; languages have labels", () => {
  const { view } = page("<pre>x</pre><p>y</p>");
  expect(setCodeLanguage(0, "PY")(view.state, view.dispatch)).toBe(true);
  expect(view.state.doc.firstChild!.attrs.language).toBe("python");
  expect(setCodeLanguage(3, "go")(view.state)).toBe(false);
  expect(normalizeLanguage(" C++ ")).toBe("cpp");
  expect(languageLabel("csharp")).toBe("C#");
  expect(languageLabel("zig")).toBe("zig");
});

test("the language menu opens only where its plugin is", () => {
  const { view } = page("<pre><code>x</code></pre>");
  expect(toggleCodeLanguageMenu(0)(view.state)).toBe(false);
  current?.destroy();
  const withMenu = (current = setup(union(defineBasicExtension(), definePlugin(codeLanguageMenuPlugin())), "<pre><code>x</code></pre>"));
  expect(withMenu.run(toggleCodeLanguageMenu(0))).toBe(true);
  expect(codeLanguageMenu(withMenu.view.state)).toBe(0);
});

test("wrap and caption are the block's own and kept in its HTML; ⌘⌥M starts a caption and takes an empty one away", () => {
  const { view, select } = page('<pre data-wrap="" data-caption="Note"><code>x</code></pre>');
  expect(view.state.doc.firstChild!.attrs).toMatchObject({ wrap: true, caption: "Note" });
  select(1);
  expect(toggleCodeWrap()(view.state, view.dispatch)).toBe(true);
  expect(view.state.doc.firstChild!.attrs.wrap).toBe(false);
  expect(setCodeCaption(null)(view.state, view.dispatch)).toBe(true);
  expect(toggleCodeCaption()(view.state, view.dispatch)).toBe(true);
  expect(view.state.doc.firstChild!.attrs.caption).toBe("");
  expect(codeCaptionFocus(view.state)).toBe(0);
  toggleCodeCaption()(view.state, view.dispatch);
  expect(view.state.doc.firstChild!.attrs.caption).toBe(null);

  const text = page("<p>x</p>");
  text.select(1);
  expect(toggleCodeWrap()(text.view.state)).toBe(false);
});

test("deleteCodeBlock takes the block out and leaves the cursor in the one after it; only code blocks", () => {
  const { run, doc, view } = page("<p>a</p><pre><code>x</code></pre><p>b</p>");
  expect(run(deleteCodeBlock(0))).toBe(false);
  expect(run(deleteCodeBlock(3))).toBe(true);
  expect(doc()).toBe('doc(paragraph("a"), paragraph("b"))');
  expect(view.state.selection.$from.parent.textContent).toBe("b");
});

test("commands given a position that is gone return false rather than throw", () => {
  const { view } = page("<p>x</p>");
  const past = view.state.doc.content.size + 5;
  for (const command of [setCodeLanguage(past, "ts"), deleteCodeBlock(past), toggleCodeWrap(past), toggleCodeLanguageMenu(past)]) {
    expect(command(view.state)).toBe(false);
  }
});

test("a caption waiting for focus is dropped when its block is deleted", () => {
  const { view, select } = page("<pre><code>a</code></pre><pre><code>b</code></pre>");
  select(1);
  toggleCodeCaption()(view.state, view.dispatch);
  expect(codeCaptionFocus(view.state)).toBe(0);
  view.dispatch(view.state.tr.delete(0, view.state.doc.firstChild!.nodeSize));
  expect(codeCaptionFocus(view.state)).toBe(null);
});
