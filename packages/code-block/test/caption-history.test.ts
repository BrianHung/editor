import { defineBasicExtension } from "@editor-components/basic";
import { redo, undo } from "@editor-components/extensions/history";
import { collabPeers, type Peer, setup } from "@editor-components/test-utils";
import type { Command, Transaction } from "prosemirror-state";
import { afterEach, expect, test } from "vitest";
import { setCodeCaption } from "../src";

const extension = defineBasicExtension();
let current: ReturnType<typeof setup> | undefined;
const page = (content?: string) => (current = setup(extension, content));
afterEach(() => current?.destroy());

test("adding a caption undoes and redoes, and so does taking it away", () => {
  const { doc, run } = page("<pre><code>abc</code></pre>");
  expect(run(setCodeCaption("cap", 0))).toBe(true);
  expect(doc()).toBe('doc(code_figure(code_block("abc"), code_caption("cap")))');
  expect(run(undo)).toBe(true);
  expect(doc()).toBe('doc(code_block("abc"))');
  expect(run(redo)).toBe(true);
  expect(doc()).toBe('doc(code_figure(code_block("abc"), code_caption("cap")))');
  expect(run(setCodeCaption(null, 1))).toBe(true);
  expect(doc()).toBe('doc(code_block("abc"))');
  expect(run(undo)).toBe(true);
  expect(doc()).toBe('doc(code_figure(code_block("abc"), code_caption("cap")))');
  expect(run(undo)).toBe(true);
  expect(doc()).toBe('doc(code_block("abc"))');
  expect(run(undo)).toBe(false);
});

test("an empty caption and a wide block's width undo with the caption", () => {
  const { doc, run, view } = page('<pre data-layout="wide"><code>x</code></pre>');
  const layout = () => view.state.doc.firstChild!.attrs.layout;
  const before = layout();
  run(setCodeCaption("", 0));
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

test("another peer's typing in the code meets a caption added, undone, redone, taken away and undone", () => {
  const {
    peers: [a, b],
    sync,
  } = collabPeers("<pre><code>abc</code></pre>", { a: extension, b: extension });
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

  on(a!, setCodeCaption("cap", 0));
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

  on(a!, setCodeCaption(null, 1));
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

test("random caption edits and typing, all undone, give back the document", () => {
  // A small seeded generator, so a failure repeats.
  let seed = 7;
  const random = (n: number) => {
    seed = (seed * 1103515245 + 12345) % 2 ** 31;
    return seed % n;
  };
  for (let round = 0; round < 40; round++) {
    const { view, run, destroy } = setup(extension, "<p>x</p><pre><code>abc</code></pre><p>y</p>");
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
      if (choice === 0) run(setCodeCaption(`c${i}`, code));
      else if (choice === 1) run(setCodeCaption(null, code));
      else if (choice === 2) view.dispatch(view.state.tr.insertText(String(i), code + 1 + random(3)));
      else run(setCodeCaption("", code));
    }
    while (run(undo));
    expect(view.state.doc.toJSON()).toEqual(start.toJSON());
    destroy();
  }
});
