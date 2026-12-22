import { type Command, redo, undo } from "@editor-components/core";
import { basicSetup } from "@editor-components/basic";
import { collabPeers, type Peer, setup, tagged } from "@editor-components/test-utils";
import type { Transaction } from "prosemirror-state";
import { afterEach, expect, test } from "vitest";
import { codeBlock } from "../src";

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
