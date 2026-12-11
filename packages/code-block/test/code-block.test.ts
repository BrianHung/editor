import { union } from "@editor-components/core";
import { defineDoc } from "@editor-components/extensions/doc";
import { defineParagraph } from "@editor-components/extensions/paragraph";
import { defineText } from "@editor-components/extensions/text";
import { defineBasicExtension } from "@editor-components/extensions/basic";
import { setup } from "@editor-components/test-utils";
import { Slice } from "prosemirror-model";
import { afterEach, expect, test } from "vitest";
import {
  closeCodeLanguageMenu,
  codeLanguageMenuOf,
  defineCodeBlock,
  deleteCodeBlock,
  languageLabel,
  normalizeLanguage,
  openCodeLanguageMenu,
  setCodeLanguage,
  toggleCodeCaption,
  toggleCodeWrap,
} from "../src";
import { codeCaptionFocusOf } from "#internal";

let current: ReturnType<typeof setup> | undefined;
// The basic set has code blocks, from this package.
const page = (content?: string) => (current = setup(defineBasicExtension(), content));
afterEach(() => current?.destroy());

test("``` makes a code block at once, in the default language", () => {
  const { type, view } = (current = setup(union(defineDoc(), defineText(), defineParagraph(), defineCodeBlock({ defaultLanguage: "ts" }))));
  type("```");
  expect(view.state.doc.firstChild!.attrs.language).toBe("typescript");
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
  expect(doc()).toBe('doc(paragraph("if (a) {", hard_break, "  b", hard_break, "  c"))');
});

test("with leaveOnBlankLines, Enter on a second blank line at the end leaves the block, dropping them", () => {
  const { type, press, doc } = (current = setup(union(defineDoc(), defineText(), defineParagraph(), defineCodeBlock({ leaveOnBlankLines: true }))));
  type("```a");
  press("Enter");
  press("Enter");
  press("Enter");
  type("b");
  expect(doc()).toBe('doc(code_block("a"), paragraph("b"))');
});

test("code from GitHub, GitLab, highlighters and VS Code keeps its language", () => {
  const { view, doc } = page(
    [
      '<div class="highlight highlight-source-rust"><pre>fn main() {}</pre></div>',
      '<pre class="code highlight" lang="python"><code>x = 1</code></pre>',
      '<pre><code class="language-js">let a</code></pre>',
      "<p></p>",
    ].join(""),
  );
  expect(view.state.doc.content.content.slice(0, 3).map((n) => n.attrs.language)).toEqual(["rust", "python", "javascript"]);
  current!.select(view.state.doc.content.size - 1);
  const clipboardData = { getData: (t: string) => ({ "vscode-editor-data": '{"mode":"typescriptreact"}', "text/plain": "a;\r\nb;" })[t] ?? "" };
  const event = Object.assign(new Event("paste"), { clipboardData }) as unknown as ClipboardEvent;
  expect(view.someProp("handlePaste", (f) => f(view, event, Slice.empty))).toBe(true);
  expect(doc()).toContain('code_block("a;\\nb;")');
  expect(view.state.doc.lastChild!.attrs.language).toBe("tsx");
});

test("commands act on the code block at a position or the selection's, and say no to a position that is gone", () => {
  const { view, run, select } = page("<p>a</p><pre><code>x</code></pre><p>b</p>");
  select(4);
  expect(run(setCodeLanguage("PY"))).toBe(true);
  expect(run(openCodeLanguageMenu())).toBe(true);
  expect(codeLanguageMenuOf(view.state)).toBe(3);
  run(closeCodeLanguageMenu());
  expect(codeLanguageMenuOf(view.state)).toBe(null);
  expect(view.state.doc.child(1).attrs.language).toBe("python");
  for (const command of [setCodeLanguage("ts", 0), deleteCodeBlock(0), toggleCodeWrap(99), openCodeLanguageMenu(99)]) expect(run(command)).toBe(false);
  expect(run(deleteCodeBlock(3))).toBe(true);
  expect(view.state.doc.childCount).toBe(2);
  expect(view.state.selection.$from.parent.textContent).toBe("b");
});

test("⌘⌥M starts a caption, which takes focus, and takes an empty one away", () => {
  const { view, select } = page('<pre data-wrap=""><code>x</code></pre>');
  select(1);
  expect(toggleCodeCaption()(view.state, view.dispatch)).toBe(true);
  expect(codeCaptionFocusOf(view.state)).toBe(0);
  toggleCodeCaption()(view.state, view.dispatch);
  expect(view.state.doc.firstChild!.attrs).toMatchObject({ caption: null, wrap: true });
});

test("⌘⌥M in code that has a caption moves focus to it", () => {
  const { view, select } = page('<pre data-caption="Setup"><code>x</code></pre>');
  select(1);
  expect(toggleCodeCaption()(view.state, view.dispatch)).toBe(true);
  expect(view.state.doc.firstChild!.attrs.caption).toBe("Setup");
  expect(codeCaptionFocusOf(view.state)).toBe(0);
});

test("languageLabel and normalizeLanguage are the package's own, for a header of yours", () => {
  expect(normalizeLanguage(" TS ")).toBe("typescript");
  expect(normalizeLanguage("text")).toBe("");
  expect(normalizeLanguage(null)).toBe("");
  expect(languageLabel("typescript")).toBe("TypeScript");
  // One not in the list is called by its id.
  expect(languageLabel("zig-ish")).toBe("zig-ish");
});
