import { defineBasicExtension } from "@editor-components/basic";
import { createState, union } from "@editor-components/core";
import { collabPeers } from "@editor-components/test-utils";
import { closeHistory, redo, undo } from "prosemirror-history";
import { type Command, type EditorState, TextSelection, type Transaction } from "prosemirror-state";
import type { DecorationSet } from "prosemirror-view";
import { describe, expect, test } from "vitest";
import { addComment, commentsOf, defineComments, setComments } from "../src";

const extension = union(defineBasicExtension(), defineComments());

/** A paragraph of `text` with a comment from `from` to `to`. */
function start(text: string, from: number, to: number): EditorState {
  let state = createState(extension, { content: `<p>${text}</p>` });
  addComment("c", { from, to })(state, (tr) => (state = state.apply(tr)));
  return state;
}

const apply = (state: EditorState, tr: Transaction) => state.apply(tr);
const run = (state: EditorState, command: Command) => {
  let next = state;
  command(state, (tr) => (next = next.apply(tr)));
  return next;
};
const anchor = (state: EditorState) => {
  const [c] = commentsOf(state).comments;
  return c && { from: c.from, to: c.to, orphaned: c.orphaned };
};

/** The text the comment's decorations cover, as drawn. */
function drawn(state: EditorState): string {
  const values: unknown[] = state.plugins.map((p) => p.spec.key?.getState(state));
  const value = values.find(
    (v): v is { comments: unknown; decorations: DecorationSet } => !!v && typeof v === "object" && "comments" in v && "decorations" in v,
  );
  const set = value?.decorations;
  return (set?.find() ?? []).map((d) => state.doc.textBetween(d.from, d.to)).join("");
}

describe("an undone edit that cut a comment short puts it back whole", () => {
  // The comment is on "23456" (3–8) in "0123456789abc".
  const cases: [string, number, number][] = [
    ["its end and after", 5, 10],
    ["before it and its start", 1, 5],
    ["inside it", 4, 6],
    ["all of it and more", 2, 10],
    ["exactly it", 3, 8],
    ["its start", 3, 5],
    ["its end", 6, 8],
  ];
  for (const [name, from, to] of cases)
    test(name, () => {
      const before = start("0123456789abc", 3, 8);
      const cut = apply(before, closeHistory(before.tr).delete(from, to));
      const undone = run(cut, undo);
      expect(anchor(undone)).toEqual({ from: 3, to: 8, orphaned: false });
      expect(drawn(undone)).toBe("23456");
      const redone = run(undone, redo);
      expect(anchor(redone)).toEqual(anchor(cut));
      expect(anchor(run(redone, undo))).toEqual({ from: 3, to: 8, orphaned: false });
    });

  test("typed over", () => {
    let state = start("0123456789abc", 3, 8);
    state = apply(state, state.tr.setSelection(TextSelection.create(state.doc, 2, 6)).insertText("X"));
    state = run(state, undo);
    expect(anchor(state)).toEqual({ from: 3, to: 8, orphaned: false });
  });

  test("backspaced a character at a time from inside its end, undone in one step", () => {
    let state = start("0123456789abc", 3, 8);
    for (let i = 0; i < 3; i++) state = apply(state, state.tr.delete(7 - i, 8 - i));
    expect(anchor(state)).toEqual({ from: 3, to: 5, orphaned: false });
    state = run(state, undo);
    expect(state.doc.textContent).toBe("0123456789abc");
    expect(anchor(state)).toEqual({ from: 3, to: 8, orphaned: false });
  });

  test("text typed at its edge and then undone and redone stays outside it", () => {
    let state = start("0123456789abc", 3, 8);
    state = apply(state, closeHistory(state.tr).delete(6, 10));
    state = apply(state, closeHistory(state.tr).insertText("wxyz", 6));
    state = run(run(state, undo), redo);
    expect(anchor(state)).toEqual({ from: 3, to: 6, orphaned: false });
    expect(drawn(state)).toBe("234");
  });

  test("an anchor loaded where it was keeps what undo needs; moved, it doesn't", () => {
    let state = start("0123456789abc", 3, 8);
    state = apply(state, closeHistory(state.tr).delete(5, 10));
    const kept = run(state, setComments(commentsOf(state).comments));
    expect(anchor(run(kept, undo))).toEqual({ from: 3, to: 8, orphaned: false });
    const moved = run(state, addComment("c", { from: 1, to: 5 }));
    // Text put back at its edge stays outside it, as typed text would.
    expect(anchor(run(moved, undo))).toEqual({ from: 1, to: 5, orphaned: false });
  });
});

test("random cuts, typing and type-overs, all undone, leave the comment where it began; redone, where they took it", () => {
  let seed = 1234567;
  const random = (n: number) => {
    seed = (seed * 1103515245 + 12345) % 2 ** 31;
    return Math.floor((seed / 2 ** 31) * n);
  };
  for (let round = 0; round < 300; round++) {
    const text = "0123456789abcdefghij";
    const from = 1 + random(18);
    const to = from + 1 + random(20 - from);
    let state = start(text, from, to);
    const steps = 1 + random(6);
    for (let i = 0; i < steps; i++) {
      const size = state.doc.content.size - 1;
      const a = 1 + random(size);
      const b = Math.min(size, a + random(6));
      const kind = random(3);
      let tr = closeHistory(state.tr);
      if (kind === 0 && a < b) tr = tr.delete(a, b);
      else if (kind === 1) tr = tr.insertText("tu", a);
      else tr = tr.insertText("V", a, b);
      state = apply(state, tr);
    }
    const end = anchor(state);
    while (true) {
      const back = run(state, undo);
      if (back === state) break;
      state = back;
    }
    expect(state.doc.textContent, `round ${round}`).toBe(text);
    expect(anchor(state), `round ${round}`).toEqual({ from, to, orphaned: false });
    expect(drawn(state)).toBe(state.doc.textBetween(from, to));
    while (true) {
      const forward = run(state, redo);
      if (forward === state) break;
      state = forward;
    }
    expect(anchor(state), `round ${round}`).toEqual(end);
  }
});

test("with two peers, the one that undoes has the comment back whole, for the other to load", () => {
  const {
    peers: [a, b],
    sync,
  } = collabPeers("<p>0123456789abc</p>", { a: extension, b: extension });
  const command = (make: Command) => (state: EditorState) => {
    let made: Transaction | undefined;
    make(state, (tr) => void (made = tr));
    if (!made) throw new Error("The command didn't run");
    return made;
  };
  a!.edit(command(addComment("c", { from: 3, to: 8 })));
  b!.edit(command(setComments([{ id: "c", from: 3, to: 8 }])));
  a!.edit((state) => closeHistory(state.tr).delete(5, 10));
  sync();
  // Peer b types inside the comment meanwhile.
  b!.edit((state) => state.tr.insertText("+", 4));
  sync();
  a!.edit(command(undo));
  sync();
  expect(a!.state.doc.textContent).toBe("012+3456789abc");
  expect(anchor(a!.state)).toEqual({ from: 3, to: 9, orphaned: false });
  b!.edit(command(setComments(commentsOf(a!.state).comments)));
  expect(anchor(b!.state)).toEqual(anchor(a!.state));
  expect(b!.state.doc.textContent).toBe(a!.state.doc.textContent);
});
