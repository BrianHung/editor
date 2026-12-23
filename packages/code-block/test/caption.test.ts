import { type Command, redo, undo, union } from "@editor-components/core";
import { basicSetup } from "@editor-components/basic";
import { collabPeers, type Peer, setup, tagged } from "@editor-components/test-utils";
import { type Transaction, TextSelection } from "prosemirror-state";
import { afterEach, expect, test, describe } from "vitest";
import { codeBlock } from "../src";
import { doc } from "@editor-components/extensions/doc";
import { paragraph } from "@editor-components/extensions/paragraph";

const b = tagged(basicSetup());

const extension = basicSetup();
let current: ReturnType<typeof setup> | undefined;
const page = (content?: Parameters<typeof setup>[1]) => (current = setup(extension, content));
afterEach(() => current?.destroy());

test("adding and removing a caption undo and redo", () => {
  const { doc, run } = page(b.doc(b.pre("abc")));
  expect(run(codeBlock.setCaption("cap", 0))).toBe(true);
  expect(doc()).toBe('doc(code_figure(code_block("abc"), code_caption("cap")))');
  expect(run(undo)).toBe(true);
  expect(doc()).toBe('doc(code_block("abc"))');
  expect(run(redo)).toBe(true);
  expect(doc()).toBe('doc(code_figure(code_block("abc"), code_caption("cap")))');
  expect(run(codeBlock.setCaption(null, 1))).toBe(true);
  expect(doc()).toBe('doc(code_block("abc"))');
  expect(run(undo)).toBe(true);
  expect(doc()).toBe('doc(code_figure(code_block("abc"), code_caption("cap")))');
  expect(run(undo)).toBe(true);
  expect(doc()).toBe('doc(code_block("abc"))');
  expect(run(undo)).toBe(false);
});

test("an empty caption and its width undo with the caption", () => {
  const { doc, run, view } = page('<pre data-layout="wide"><code>x</code></pre>');
  const layout = () => view.state.doc.firstChild!.attrs.layout;
  const before = layout();
  run(codeBlock.setCaption("", 0));
  expect(doc()).toBe('doc(code_figure(code_block("x"), code_caption))');
  run(undo);
  expect(doc()).toBe('doc(code_block("x"))');
  expect(layout()).toBe(before);
});

/** Run a command as a peer would, through its dispatch. */
const on = (peer: Peer, command: Command) =>
  peer.edit((state) => {
    let made: Transaction | undefined;
    if (!command(state, (tr) => void (made = tr))) throw new Error("The command failed");
    return made!;
  });

test("peer typing meets caption add, undo, redo and removal", () => {
  // another peer's typing in the code meets a caption added, undone, redone, taken away and undone
  const {
    peers: [a, b],
    sync,
  } = collabPeers(({ doc, pre }) => doc(pre("abc")), { a: extension, b: extension });
  const same = () => expect(a!.state.doc.toJSON()).toEqual(b!.state.doc.toJSON());
  /** B types `ch` after the code's "a", wherever the code is now. */
  const typeInCode = (ch: string) =>
    b!.edit((s) => {
      let at = -1;
      s.doc.descendants((node, pos) => {
        if (node.type.name === "code_block") at = pos + 2;
      });
      return s.tr.insertText(ch, at);
    });

  on(a!, codeBlock.setCaption("cap", 0));
  typeInCode("1");
  sync();
  same();
  expect(a!.state.doc.toString()).toBe('doc(code_figure(code_block("a1bc"), code_caption("cap")))');

  on(a!, undo);
  typeInCode("2");
  sync();
  same();
  expect(a!.state.doc.toString()).toBe('doc(code_block("a21bc"))');

  on(a!, redo);
  typeInCode("3");
  sync();
  same();
  expect(a!.state.doc.toString()).toBe('doc(code_figure(code_block("a321bc"), code_caption("cap")))');

  on(a!, codeBlock.setCaption(null, 1));
  typeInCode("4");
  sync();
  same();
  expect(a!.state.doc.toString()).toBe('doc(code_block("a4321bc"))');

  on(a!, undo);
  typeInCode("5");
  sync();
  same();
  expect(a!.state.doc.toString()).toBe('doc(code_figure(code_block("a54321bc"), code_caption("cap")))');
});

test("random caption edits all undone restore the document", () => {
  // A small seeded generator, so a failure repeats.
  let seed = 7;
  const random = (n: number) => {
    seed = (seed * 1103515245 + 12345) % 2 ** 31;
    return seed % n;
  };
  for (let round = 0; round < 40; round++) {
    const { view, run, destroy } = setup(extension, b.doc(b.p("x"), b.pre("abc"), b.p("y")));
    const start = view.state.doc;
    const codeAt = () => {
      let at = -1;
      view.state.doc.descendants((node, pos) => {
        if (node.type.name === "code_block") at = pos;
      });
      return at;
    };
    for (let i = 0; i < 12; i++) {
      const code = codeAt();
      const choice = random(4);
      if (choice === 0) run(codeBlock.setCaption(`c${i}`, code));
      else if (choice === 1) run(codeBlock.setCaption(null, code));
      else if (choice === 2) view.dispatch(view.state.tr.insertText(String(i), code + 1 + random(3)));
      else run(codeBlock.setCaption("", code));
    }
    while (run(undo));
    expect(view.state.doc.toJSON()).toEqual(start.toJSON());
    destroy();
  }
});

describe("pasting a hard break", () => {
  const b = tagged(basicSetup());

  // `pasteOneLine` reads the slice's text with `textBetween` and no leaf text, so a hard break
  // (Shift+Enter in a paragraph) reads as nothing and its words run together.
  test("a hard break pasted in a caption keeps words apart", () => {
    const { view, destroy } = setup(basicSetup(), b.doc(b.pre("x"), b.p("one", b.br(), "two")));
    codeBlock.setCaption("", 0)(view.state, view.dispatch);
    const figure = view.state.doc.firstChild!;
    const para = view.state.doc.child(1);
    const paraStart = figure.nodeSize + 1;
    const slice = view.state.doc.slice(paraStart - 1, paraStart + para.content.size + 1);
    expect(slice.content.firstChild!.type.name).toBe("paragraph");
    const captionStart = 1 + figure.firstChild!.nodeSize + 1;
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, captionStart)));
    view.someProp("handlePaste", (f) => f(view, new Event("paste") as ClipboardEvent, slice, false));
    expect(view.state.doc.firstChild!.lastChild!.textContent).toBe("one two");
    destroy();
  });
});

describe("pasting lines", () => {
  // Lines pasted in a caption (from VS Code, in either mode, or as plain text) join into its one line,
  // rather than carrying the caption's tail out of the figure into a paragraph after it.
  test.each([
    ["VS Code, code", "code", '{"mode":"python"}'],
    ["VS Code, lines", "lines", '{"mode":"python"}'],
    ["plain text", "code", ""],
  ] as const)("%s: lines pasted in a caption stay in it", (_name, pasteFromEditor, vscode) => {
    const { view, destroy } = setup(union(doc(), paragraph(), codeBlock({ pasteFromEditor })), ({ doc, p, pre }) => doc(pre("x"), p("end")));
    codeBlock.setCaption("note", 0)(view.state, view.dispatch);
    const captionStart = 1 + view.state.doc.firstChild!.firstChild!.nodeSize + 1;
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, captionStart + 2)));
    const text = "a = 1\nb = 2";
    const event = Object.assign(new Event("paste"), {
      clipboardData: { getData: (t: string) => ({ "vscode-editor-data": vscode, "text/plain": text })[t] ?? "" },
    }) as unknown as ClipboardEvent;
    // ProseMirror's own paste path: the plugins' handlePaste, then the default.
    view.pasteText(text, event);
    const { doc: content } = view.state;
    expect(content.childCount).toBe(2);
    expect(content.firstChild!.type.name).toBe("code_figure");
    expect(content.firstChild!.firstChild!.textContent).toBe("x");
    expect(content.firstChild!.lastChild!.textContent).toMatch(/^noa = 1\s*b = 2te$/);
    destroy();
  });
});

describe("arrows", () => {
  const b = tagged(basicSetup());

  let current: ReturnType<typeof setup> | undefined;
  afterEach(() => current?.destroy());

  // ↓ on the last line of captioned code goes into the caption right below: `codeBlock.exitBelow` asks
  // whether the code block ends the document, not its figure.
  test("↓ on captioned code's last line keeps the caption", () => {
    const { view, doc } = (current = setup(union(basicSetup(), codeBlock.exitOnArrowDown()), b.doc(b.p("x"))));
    const { code_figure, code_block, code_caption, paragraph } = view.state.schema.nodes;
    const figure = code_figure!.create(null, [
      code_block!.create(null, view.state.schema.text("a")),
      code_caption!.create(null, view.state.schema.text("cap")),
    ]);
    view.dispatch(view.state.tr.replaceWith(0, view.state.doc.content.size, [paragraph!.create(), figure]));
    // The end of the code: paragraph (2), figure open (1), code open (1), "a".
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 5)));
    expect(view.state.selection.$from.parent.type.name).toBe("code_block");
    // Without the view: jsdom has no layout for `endOfTextblock`, which is true on this one line anyway.
    expect(codeBlock.exitBelow(view.state, view.dispatch)).toBe(false);
    expect(doc()).toBe('doc(paragraph, code_figure(code_block("a"), code_caption("cap")))');
  });
});
