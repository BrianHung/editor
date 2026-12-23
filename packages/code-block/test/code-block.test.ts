import { Command, type Extension, undo, union, createState } from "@editor-components/core";
import { doc } from "@editor-components/extensions/doc";
import { paragraph } from "@editor-components/extensions/paragraph";
import { basicSetup } from "@editor-components/basic";
import { blockTypesOf } from "@editor-components/extensions/block-types";
import { setup, collabPeers, tagged } from "@editor-components/test-utils";
import { Slice } from "prosemirror-model";
import { type Transaction, TextSelection } from "prosemirror-state";
import { afterEach, expect, test, vi, describe } from "vitest";
import { codeBlock } from "../src";
import { codeLanguageMenuOf } from "#internal";
import { markdownOf } from "@editor-components/markdown";
import { history } from "@editor-components/extensions/history";

// jsdom measures no text; ProseMirror asks whether the caret is on a block's last line.
Range.prototype.getClientRects = () => [] as unknown as DOMRectList;
Range.prototype.getBoundingClientRect = () => new DOMRect();

let current: ReturnType<typeof setup> | undefined;
// The basic set has code blocks, from this package.
const page = (content?: Parameters<typeof setup>[1]) => (current = setup(basicSetup(), content));
afterEach(() => current?.destroy());

test("``` makes a code block at once, in the default language", () => {
  const { type, view } = (current = setup(union(doc(), paragraph(), codeBlock({ defaultLanguage: "ts" }))));
  type("```");
  expect(view.state.doc.firstChild!.attrs.language).toBe("typescript");
});

test("a new code block starts in the current default language", () => {
  let last = "python";
  const { view, select } = (current = setup(union(doc(), paragraph(), codeBlock({ defaultLanguage: () => last })), ({ doc, p }) => doc(p("x"), p("y"))));
  const code = blockTypesOf(view.state).find((type) => type.id === "code")!;
  code.turnInto!(view.state, view.dispatch, view);
  expect(view.state.doc.firstChild!.attrs.language).toBe("python");
  last = "rust";
  select(view.state.doc.content.size - 1);
  code.turnInto!(view.state, view.dispatch, view);
  expect(view.state.doc.lastChild!.attrs.language).toBe("rust");
});

test("Enter keeps the indent; Backspace at start makes a paragraph", () => {
  // Enter keeps the line's indent; Backspace at the start makes a paragraph, keeping the text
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

test("exitCodeOnTripleEnter leaves on a second blank line", () => {
  // with exitCodeOnTripleEnter(), Enter on a second blank line at the end leaves the block, dropping them
  const { type, press, doc: outline } = (current = setup(union(doc(), paragraph(), codeBlock(), codeBlock.exitOnTripleEnter())));
  type("```a");
  press("Enter");
  press("Enter");
  press("Enter");
  type("b");
  expect(outline()).toBe('doc(code_block("a"), paragraph("b"))');
});

/** Paragraphs and code blocks, with `options`. */
const plain = (options?: Parameters<typeof codeBlock>[0], content?: Parameters<typeof setup>[1], ...ways: Extension[]) =>
  (current = setup(union(doc(), paragraph(), codeBlock(options), ...ways), content));

test("exitCodeOnClosingFence leaves on a last-line fence", () => {
  // with exitCodeOnClosingFence(), Enter on a last line of ``` leaves the block, dropping the fence; a fence further up is code
  const { type, press, doc } = plain({}, undefined, codeBlock.exitOnClosingFence());
  type("```a");
  press("Enter");
  type("```");
  press("Enter");
  type("b");
  expect(doc()).toBe('doc(code_block("a"), paragraph("b"))');
  const other = plain();
  other.type("```a");
  other.press("Enter");
  other.type("```");
  other.press("Enter");
  expect(other.doc()).toBe('doc(code_block("a\\n```\\n"))');
  // A block of only the fence goes, a paragraph in its place.
  const only = plain({}, undefined, codeBlock.exitOnClosingFence());
  only.type("```");
  only.type("```");
  only.press("Enter");
  only.type("b");
  expect(only.doc()).toBe('doc(paragraph("b"))');
});

test('fenceOn "enter" opens the block on Enter', () => {
  // with fenceOn "enter", ``` stays text until Enter, and the block takes the language typed after it
  const { type, press, doc, view } = plain({ fenceOn: "enter" });
  type("```js");
  expect(doc()).toBe('doc(paragraph("```js"))');
  press("Enter");
  type("x");
  expect(doc()).toBe('doc(code_block("x"))');
  expect(view.state.doc.firstChild!.attrs.language).toBe("javascript");
  // Not with text after the caret, nor anything but a fence on the line.
  const other = plain({ fenceOn: "enter", defaultLanguage: "ts" });
  other.type("```");
  other.press("Enter");
  expect(other.view.state.doc.firstChild!.attrs.language).toBe("typescript");
  other.type("y");
  expect(other.doc()).toBe('doc(code_block("y"))');
});

test('fenceOn "space" opens the block on the space', () => {
  // with fenceOn "space", ``` and a space open a block at once, in the language typed between; Enter still does
  const { type, doc, view } = plain({ fenceOn: "space", defaultLanguage: "ts" });
  type("```");
  expect(doc()).toBe('doc(paragraph("```"))');
  type(" const a");
  expect(doc()).toBe('doc(code_block("const a"))');
  expect(view.state.doc.firstChild!.attrs.language).toBe("typescript");
  const named = plain({ fenceOn: "space" });
  named.type("```js x");
  expect(named.doc()).toBe('doc(code_block("x"))');
  expect(named.view.state.doc.firstChild!.attrs.language).toBe("javascript");
  const entered = plain({ fenceOn: "space" });
  entered.type("```py");
  entered.press("Enter");
  entered.type("y");
  expect(entered.doc()).toBe('doc(code_block("y"))');
  // Not inside a line of text.
  const inline = plain({ fenceOn: "space" });
  inline.type("a ``` b");
  expect(inline.doc()).toBe('doc(paragraph("a ``` b"))');
});

test("lineAfterFence adds an empty line after a final block", () => {
  // lineAfterFence: a fence's block at the end gets an empty line after it, which leaving the block moves to
  const { type, press, doc } = plain({ fenceOn: "space", lineAfterFence: true }, undefined, codeBlock.exitOnClosingFence());
  type("``` a");
  expect(doc()).toBe('doc(code_block("a"), paragraph)');
  press("Enter");
  type("```");
  press("Enter");
  type("b");
  expect(doc()).toBe('doc(code_block("a"), paragraph("b"))');
  // Not before a block that follows, and not without the option.
  const middle = plain({ lineAfterFence: true }, ({ doc, p }) => doc(p(), p("x")));
  middle.type("```");
  expect(middle.doc()).toBe('doc(code_block, paragraph("x"))');
  const off = plain({ fenceOn: "space" });
  off.type("``` a");
  expect(off.doc()).toBe('doc(code_block("a"))');
});

test("indentUnit sets Tab's indent; null frees the keys", () => {
  // indentUnit: Tab indents code with a tab, Shift+Tab takes one off; null leaves both keys to the page
  const { type, press, doc } = plain({ indentUnit: "\t" });
  type("```a");
  expect(press("Tab")).toBe(true);
  expect(doc()).toBe('doc(code_block("a\\t"))');
  current!.select(1);
  press("Tab");
  press("Shift-Tab");
  press("Shift-Tab");
  expect(doc()).toBe('doc(code_block("a\\t"))');
  // An empty unit is none, not a pattern that can't be made.
  const empty = plain({ indentUnit: "" });
  empty.type("```a");
  expect(empty.press("Shift-Tab")).toBe(false);
  const none = plain({ indentUnit: null });
  none.type("```a");
  expect(none.press("Tab")).toBe(false);
  expect(none.press("Shift-Tab")).toBe(false);
});

test("codeBlock.indentLines indents each touched line's start", () => {
  // codeBlock.indentLines indents each line the selection touches at its start, the caret's alone too
  const { type, doc: outline, run, select } = (current = setup(union(doc(), paragraph(), codeBlock())));
  type("```ab");
  select(2);
  expect(run(codeBlock.indentLines("\t"))).toBe(true);
  expect(outline()).toBe('doc(code_block("\\tab"))');
  expect(current.view.state.selection.from).toBe(3);
});

test("codeBlock.indentLines indents lines and undoes as one", () => {
  const { view, run, doc, select } = page("<pre><code>ab\ncd\nef</code></pre>");
  select(2, 5);
  expect(run(codeBlock.indentLines("\t"))).toBe(true);
  expect(doc()).toBe('doc(code_block("\\tab\\n\\tcd\\nef"))');
  run(undo);
  expect(view.state.doc.textContent).toBe("ab\ncd\nef");
});

test("exitCodeOnArrowDown adds a paragraph after the last block", () => {
  // with exitCodeOnArrowDown(), ↓ on the last line of a code block that ends the document starts a paragraph after it; elsewhere it is the caret's
  const { type, press, doc } = plain({}, undefined, codeBlock.exitOnArrowDown());
  type("```a");
  expect(press("ArrowDown")).toBe(true);
  type("b");
  expect(doc()).toBe('doc(code_block("a"), paragraph("b"))');
  const other = plain({}, undefined, codeBlock.exitOnArrowDown());
  other.type("```a");
  other.press("Enter");
  other.type("c");
  other.select(2);
  expect(other.press("ArrowDown")).toBe(false);
  const off = plain();
  off.type("```a");
  expect(off.press("ArrowDown")).toBe(false);
});

test("code pasted from editors and highlighters keeps its language", () => {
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
  expect(view.someProp("handlePaste", (f) => f(view, event, Slice.empty, false))).toBe(true);
  expect(doc()).toContain('code_block("a;\\nb;")');
  expect(view.state.doc.lastChild!.attrs.language).toBe("tsx");
});

test('pasteFromEditor "lines" pastes a paragraph per line', () => {
  // with pasteFromEditor: "lines", code from VS Code comes in a paragraph a line, its indent kept
  const { view, type, doc } = plain({ pasteFromEditor: "lines" });
  type("x ");
  const clipboardData = { getData: (t: string) => ({ "vscode-editor-data": '{"mode":"python"}', "text/plain": "if a:\r\n    b\r\n\r\nc" })[t] ?? "" };
  const event = Object.assign(new Event("paste"), { clipboardData }) as unknown as ClipboardEvent;
  const dispatch = vi.spyOn(view, "dispatch");
  expect(view.someProp("handlePaste", (f) => f(view, event, Slice.empty, false))).toBe(true);
  expect(doc()).toBe('doc(paragraph("x if a:"), paragraph("    b"), paragraph, paragraph("c"))');
  // A paste, as ProseMirror's own marks one, for what listens for pastes.
  expect(dispatch.mock.calls[0]?.[0].getMeta("paste")).toBe(true);
});

test("code drawn one element a line pastes as one block", () => {
  const { doc } = page("<pre><code><div>a</div><div><br></div><div>  b</div></code></pre><pre>x<br>y</pre>");
  expect(doc()).toBe('doc(code_block("a\\n\\n  b"), code_block("x\\ny"))');
});

test("commands target a position or the selection's block", () => {
  // commands act on the code block at a position or the selection's, and say no to a position that is gone
  const { view, run, select } = page("<p>a</p><pre><code>x</code></pre><p>b</p>");
  select(4);
  expect(run(codeBlock.setLanguage("PY"))).toBe(true);
  expect(run(codeBlock.openLanguageMenu)).toBe(true);
  expect(codeLanguageMenuOf(view.state)).toBe(3);
  run(codeBlock.closeLanguageMenu);
  expect(codeLanguageMenuOf(view.state)).toBe(null);
  expect(view.state.doc.child(1).attrs.language).toBe("python");
  for (const command of [codeBlock.setLanguage("ts", 0), codeBlock.removeAt(0), codeBlock.toggleWrapAt(99), codeBlock.openLanguageMenuAt(99)])
    expect(run(command)).toBe(false);
  expect(run(codeBlock.removeAt(3))).toBe(true);
  expect(view.state.doc.childCount).toBe(2);
  expect(view.state.selection.$from.parent.textContent).toBe("b");
});

const figure = '<figure data-node="code_figure"><pre data-wrap=""><code>x</code></pre><figcaption>Setup</figcaption></figure>';

test("⌘⌥M toggles a caption figure around the code", () => {
  // ⌘⌥M starts a caption, a figure around the code with the cursor in it, and takes an empty one away
  const { view, select, doc } = page('<pre data-wrap=""><code>x</code></pre>');
  select(1);
  expect(codeBlock.toggleCaption(view.state, view.dispatch)).toBe(true);
  expect(doc()).toBe('doc(code_figure(code_block("x"), code_caption))');
  expect(view.state.selection.$from.parent.type.name).toBe("code_caption");
  expect(view.state.doc.firstChild!.firstChild!.attrs.wrap).toBe(true);
  codeBlock.toggleCaption(view.state, view.dispatch);
  expect(doc()).toBe('doc(code_block("x"))');
  expect(view.state.doc.firstChild!.attrs.wrap).toBe(true);
  expect(view.state.selection.$from.parent.type.name).toBe("code_block");
});

test("⌘⌥M goes between code and a caption with words, which stays", () => {
  const { view, select, doc } = page(figure);
  select(2);
  expect(codeBlock.toggleCaption(view.state, view.dispatch)).toBe(true);
  expect(view.state.selection.$from.parent.textContent).toBe("Setup");
  expect(view.state.selection.$from.parentOffset).toBe(5);
  codeBlock.toggleCaption(view.state, view.dispatch);
  expect(view.state.selection.$from.parent.type.name).toBe("code_block");
  expect(doc()).toBe('doc(code_figure(code_block("x"), code_caption("Setup")))');
});

test("a caption reads and writes as figure and figcaption", () => {
  // a caption reads and writes as HTML: a figure with the code and a figcaption, anyone's too
  const { view } = page(figure);
  expect(view.state.doc.firstChild?.lastChild?.textContent).toBe("Setup");
  const html = view.dom.innerHTML;
  expect(html).toContain('<figure data-node="code_figure"><pre data-wrap="">');
  expect(html).toContain("<figcaption>Setup</figcaption></figure>");
  const other = page("<figure><pre><code>y</code></pre><figcaption>From a docs site</figcaption></figure>");
  expect(other.doc()).toBe('doc(code_figure(code_block("y"), code_caption("From a docs site")))');
});

test("codeBlock.setCaption writes, replaces and removes a caption", () => {
  // codeBlock.setCaption writes, replaces and takes away a caption; the width goes with the figure
  const { view, doc, run } = page('<pre data-layout="wide"><code>x</code></pre>');
  expect(run(codeBlock.setCaption("One", 0))).toBe(true);
  expect(doc()).toBe('doc(code_figure(code_block("x"), code_caption("One")))');
  expect(view.state.doc.firstChild!.attrs.layout).toBe("wide");
  expect(view.state.doc.firstChild!.firstChild!.attrs.layout).toBe(null);
  expect(run(codeBlock.setCaption("Two", 1))).toBe(true);
  expect(doc()).toBe('doc(code_figure(code_block("x"), code_caption("Two")))');
  expect(run(codeBlock.setCaption(null, 1))).toBe(true);
  expect(doc()).toBe('doc(code_block("x"))');
  expect(view.state.doc.firstChild!.attrs.layout).toBe("wide");
});

test("adding a caption keeps every position in the code", () => {
  // a caption added or taken away keeps every position in the code: the code is wrapped and lifted, not made again
  const { view } = page("<pre><code>abc</code></pre>");
  const caught = (command: Command) => {
    let made: Transaction | undefined;
    command(view.state, (tr) => void (made = tr));
    view.dispatch(made!);
    return made!;
  };
  // Between "a" and "b", in the code: one on in the figure, and back again once the caption goes.
  const added = caught(codeBlock.setCaption("Setup", 0));
  expect(added.mapping.mapResult(2).deleted).toBe(false);
  expect(added.mapping.map(2)).toBe(3);
  const taken = caught(codeBlock.setCaption(null, 1));
  expect(taken.mapping.mapResult(3).deleted).toBe(false);
  expect(taken.mapping.map(3)).toBe(2);
  expect(view.state.doc.toString()).toBe('doc(code_block("abc"))');
});

test("deleting a captioned code block takes its figure with it", () => {
  const { doc, run } = page('<p>a</p><figure data-node="code_figure"><pre><code>x</code></pre><figcaption>Setup</figcaption></figure>');
  expect(run(codeBlock.removeAt(3))).toBe(true);
  expect(doc()).toBe('doc(paragraph("a"))');
});

test("caption keys: Enter, Escape and Backspace", () => {
  // in a caption, Enter goes on to a line after the figure, Escape back to the code, and Backspace in an empty one takes it away
  const { view, select, press, doc, run } = page(figure);
  // In "Setup", after "Set".
  select(8);
  press("Enter");
  expect(doc()).toBe('doc(code_figure(code_block("x"), code_caption("Set")), paragraph("up"))');
  expect(view.state.selection.$from.parent.type.name).toBe("paragraph");
  select(6);
  press("Escape");
  expect(view.state.selection.$from.parent.type.name).toBe("code_block");
  // Backspace at the start of a caption with words goes to the code and joins nothing.
  select(5);
  press("Backspace");
  expect(doc()).toBe('doc(code_figure(code_block("x"), code_caption("Set")), paragraph("up"))');
  expect(view.state.selection.$from.parent.type.name).toBe("code_block");
  run(codeBlock.setCaption("", 1));
  select(5);
  press("Backspace");
  expect(doc()).toBe('doc(code_block("x"), paragraph("up"))');
});

test("Delete at captioned code's end joins nothing", () => {
  const { view, select, press, doc } = page(figure);
  select(2);
  press("Delete");
  expect(doc()).toBe('doc(code_figure(code_block("x"), code_caption("Setup")))');
  press("Mod-Enter");
  expect(doc()).toBe('doc(code_figure(code_block("x"), code_caption("Setup")), paragraph)');
  expect(view.state.selection.$from.parent.type.name).toBe("paragraph");
});

test("codeLanguageLabel and normalizeCodeLanguage are exported", () => {
  // codeLanguageLabel and normalizeCodeLanguage are the package's own, for a header of yours
  expect(codeBlock.normalizeLanguage(" TS ")).toBe("typescript");
  expect(codeBlock.normalizeLanguage("text")).toBe("");
  expect(codeBlock.normalizeLanguage(null)).toBe("");
  expect(codeBlock.languageLabel("typescript")).toBe("TypeScript");
  // One not in the list is called by its id.
  expect(codeBlock.languageLabel("zig-ish")).toBe("zig-ish");
});

test("the package's keys are named commands", () => {
  const moved = union(basicSetup(), codeBlock.toggleCaption.keys(["Mod-Shift-m"]), codeBlock.exit.keys([]), codeBlock.set.keys([]));
  const { view, select, press, doc } = (current = setup(moved, ({ doc, pre }) => doc(pre("x"))));
  expect(Command.keysOf(view.state, codeBlock.toggleCaption)).toEqual(["Mod-Shift-m"]);
  expect(Command.keysOf(view.state, codeBlock.exitCaption)).toEqual(["Escape"]);
  select(2);
  press("Mod-Alt-m");
  expect(view.state.doc.toString()).not.toContain("code_caption");
  press("Mod-Shift-m");
  expect(view.state.doc.toString()).toContain("code_caption");
  press("Escape");
  expect(view.state.selection.$from.parent.type.name).toBe("code_block");
  press("Mod-Enter");
  expect(doc()).not.toContain("paragraph");
  expect(Command.keysOf(view.state, codeBlock.set)).toEqual([]);
});

test("a language named like an Object member is ordinary", () => {
  for (const name of ["constructor", "__proto__", "toString"]) expect(codeBlock.normalizeLanguage(name)).toBe(name.toLowerCase());
  const { doc } = page('<pre data-language="constructor"><code>x</code></pre><pre data-language="__proto__"><code>y</code></pre>');
  expect(doc()).toBe('doc(code_block("x"), code_block("y"))');
});

test("captions: false removes the caption nodes and keys", () => {
  // with captions: false the schema has no caption nodes, ⌘⌥M does nothing, and ⌘Enter still leaves the code
  const plain = union(doc(), paragraph(), codeBlock({ captions: false }));
  const { view, select, press, doc: outline, run } = (current = setup(plain, ({ doc, pre }) => doc(pre("x"))));
  expect(view.state.schema.nodes.code_figure).toBeUndefined();
  expect(view.state.schema.nodes.code_caption).toBeUndefined();
  select(2);
  press("Mod-Alt-m");
  expect(run(codeBlock.toggleCaption)).toBe(false);
  expect(run(codeBlock.setCaption("Setup"))).toBe(false);
  expect(view.state.doc.toString()).not.toContain("code_caption");
  press("Mod-Enter");
  expect(outline()).toBe('doc(code_block("x"), paragraph)');
  // A figure in pasted HTML comes in as its code.
  const pasted = setup(plain, '<figure data-node="code_figure"><pre><code>y</code></pre><figcaption>Setup</figcaption></figure>');
  expect(pasted.view.state.doc.firstChild?.type.name).toBe("code_block");
  pasted.destroy();
});

describe("leaving indented code", () => {
  let current: ReturnType<typeof setup> | undefined;
  afterEach(() => current?.destroy());
  const plain = (way: Extension) => (current = setup(union(doc(), paragraph(), codeBlock(), way)));

  // Enter keeps the line's indent, so in indented code the blank lines are "  ", never "\n\n":
  // triple Enter never leaves.
  test("codeBlock.exitOnTripleEnter() leaves indented code too", () => {
    const { type, press, doc } = plain(codeBlock.exitOnTripleEnter());
    type("```a");
    press("Enter");
    type("  b");
    press("Enter");
    press("Enter");
    press("Enter");
    type("c");
    expect(doc()).toBe('doc(code_block("a\\n  b"), paragraph("c"))');
  });

  // Likewise a closing fence typed on an auto-indented line (Markdown allows up to three spaces).
  test("exitCodeOnClosingFence leaves on an indented fence", () => {
    const { type, press, doc } = plain(codeBlock.exitOnClosingFence());
    type("```a");
    press("Enter");
    type("  b");
    press("Enter");
    type("```");
    press("Enter");
    type("c");
    expect(doc()).toBe('doc(code_block("a\\n  b"), paragraph("c"))');
  });
});

describe("Backspace", () => {
  const b = tagged(basicSetup());

  const extension = basicSetup();

  /** A page with code "a\nb", captioned `caption`, the cursor at the code's start. */
  function captioned(caption: string) {
    const t = setup(extension, b.doc(b.p("x"), b.pre("a\nb")));
    t.run(codeBlock.setCaption(caption, 3));
    t.view.dispatch(history.isolate(t.view.state.tr));
    t.select(5);
    return t;
  }

  test("Backspace at captioned code's start makes a paragraph", () => {
    // Backspace at the start of captioned code makes it a paragraph, its caption the next; undo puts the figure back
    const t = captioned("cap");
    const before = t.view.state.doc;
    expect(t.doc()).toBe('doc(paragraph("x"), code_figure(code_block("a\\nb"), code_caption("cap")))');
    expect(t.press("Backspace")).toBe(true);
    expect(t.doc()).toBe('doc(paragraph("x"), paragraph("a", hard_break, "b"), paragraph("cap"))');
    expect(t.view.state.selection.from).toBe(4);
    t.press("Mod-z");
    expect(t.view.state.doc.toString()).toBe(before.toString());
    t.destroy();
  });

  test("an empty caption goes with the figure", () => {
    const t = captioned("");
    t.press("Backspace");
    expect(t.doc()).toBe('doc(paragraph("x"), paragraph("a", hard_break, "b"))');
    t.destroy();
  });

  test("what it makes reads back from Markdown", () => {
    const t = captioned("cap");
    t.press("Backspace");
    const markdown = markdownOf(createState(extension));
    expect(markdown.parse(markdown.serialize(t.view.state.doc)).toString()).toBe(t.doc());
    t.destroy();
  });

  test("with two peers, text typed in the code meanwhile stays", () => {
    const {
      peers: [a, b],
      sync,
    } = collabPeers(({ doc, p, pre }) => doc(p("x"), pre("a\nb")), { a: extension, b: extension });
    const run = (command: typeof codeBlock.toParagraph) => (state: Parameters<typeof codeBlock.toParagraph>[0]) => {
      let made: Transaction | undefined;
      command(state, (tr) => void (made = tr));
      if (!made) throw new Error("The command didn't run");
      return made;
    };
    a!.edit(run(codeBlock.setCaption("cap", 3)));
    sync();
    a!.edit((state) => state.tr.setSelection(TextSelection.create(state.doc, 5)));
    a!.edit(run(codeBlock.toParagraph));
    b!.edit((state) => state.tr.insertText("!", 6));
    sync();
    expect(a!.state.doc.toString()).toBe(b!.state.doc.toString());
    expect(a!.state.doc.toString()).toBe('doc(paragraph("x"), paragraph("a!", hard_break, "b"), paragraph("cap"))');
  });
});
