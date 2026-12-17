import { basicSetup } from "@editor-components/basic";
import { type Command, createState, union } from "@editor-components/core";
import { collabPeers } from "@editor-components/test-utils";
import { redo, undo } from "@editor-components/core";
import { history } from "@editor-components/extensions/history";
import { type EditorState, TextSelection, type Transaction } from "prosemirror-state";
import type { DecorationSet } from "prosemirror-view";
import { describe, expect, test } from "vitest";
import { addComment, commentsOf, comments, setComments } from "../src";

const extension = union(basicSetup(), comments());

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
      const cut = apply(before, history.isolate(before.tr, "before").delete(from, to));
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

  test("backspacing from inside its end undoes in one step", () => {
    let state = start("0123456789abc", 3, 8);
    for (let i = 0; i < 3; i++) state = apply(state, state.tr.delete(7 - i, 8 - i));
    expect(anchor(state)).toEqual({ from: 3, to: 5, orphaned: false });
    state = run(state, undo);
    expect(state.doc.textContent).toBe("0123456789abc");
    expect(anchor(state)).toEqual({ from: 3, to: 8, orphaned: false });
  });

  test("text typed at its edge stays outside through undo", () => {
    let state = start("0123456789abc", 3, 8);
    state = apply(state, history.isolate(state.tr, "before").delete(6, 10));
    state = apply(state, history.isolate(state.tr, "before").insertText("wxyz", 6));
    state = run(run(state, undo), redo);
    expect(anchor(state)).toEqual({ from: 3, to: 6, orphaned: false });
    expect(drawn(state)).toBe("234");
  });

  test("an anchor reloaded in place keeps undo's data", () => {
    let state = start("0123456789abc", 3, 8);
    state = apply(state, history.isolate(state.tr, "before").delete(5, 10));
    const kept = run(state, setComments(commentsOf(state).comments));
    expect(anchor(run(kept, undo))).toEqual({ from: 3, to: 8, orphaned: false });
    const moved = run(state, addComment("c", { from: 1, to: 5 }));
    // Text put back at its edge stays outside it, as typed text would.
    expect(anchor(run(moved, undo))).toEqual({ from: 1, to: 5, orphaned: false });
  });
});

test("random cuts and typing undo and redo the comment", () => {
  // random cuts, typing and type-overs, all undone, leave the comment where it began; redone, where they took it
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
      let tr = history.isolate(state.tr, "before");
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

test("the undoing peer has the comment back whole", () => {
  // with two peers, the one that undoes has the comment back whole, for the other to load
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
  a!.edit((state) => history.isolate(state.tr, "before").delete(5, 10));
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

describe("undo restores an end to its position before the edit", () => {
  test("a delete at the start, then Enter at the cut, undone twice", () => {
    let state = start("de fgh", 1, 6);
    state = apply(state, history.isolate(state.tr, "before").delete(1, 3));
    state = apply(state, history.isolate(state.tr, "before").split(1));
    state = run(run(state, undo), undo);
    expect(state.doc.textContent).toBe("de fgh");
    expect(anchor(state)).toEqual({ from: 1, to: 6, orphaned: false });
  });

  test("a word backspaced and retyped undoes in one step", () => {
    let state = start("hello brave world", 7, 18);
    for (let pos = 12; pos > 7; pos--) state = apply(state, state.tr.delete(pos - 1, pos));
    state = apply(state, state.tr.insertText("bold", 7));
    expect(anchor(state)).toEqual({ from: 11, to: 17, orphaned: false });
    state = run(state, undo);
    expect(state.doc.textContent).toBe("hello brave world");
    expect(anchor(state)).toEqual({ from: 7, to: 18, orphaned: false });
  });

  test("deletes across paragraphs to and over the comment", () => {
    // a delete across paragraphs, from inside the comment to the end of the document, and one over all of it
    for (const [from, to] of [
      [5, 18],
      [1, 18],
      [6, 12],
    ] as const) {
      let state = createState(extension, { content: "<p>abc abc</p><p>def</p>" });
      state = run(state, addComment("c", { from: 5, to: 7 }));
      const before = anchor(state);
      state = apply(state, history.isolate(state.tr, "before").delete(from, Math.min(to, state.doc.content.size)));
      state = run(state, undo);
      expect(anchor(state), `${from}-${to}`).toEqual(before);
    }
  });
});

test("random cross-paragraph edits undo and redo comments", () => {
  // random cuts, typing, Enter, joins and deletes across paragraphs, each undone and redone, put the comments back where they were
  let seed = 7;
  const random = (n: number) => {
    seed = (seed * 1103515245 + 12345) % 2 ** 31;
    return Math.floor((seed / 2 ** 31) * n);
  };
  const all = (state: EditorState) => commentsOf(state).comments.map(({ id, from, to }) => `${id} ${from}-${to}`);
  for (let round = 0; round < 300; round++) {
    let state = createState(extension, { content: "<p>abc de fgh</p><p>ij abc de</p><p>fgh ij</p>" });
    const textAt = () => {
      const out: number[] = [];
      state.doc.descendants((node, pos) => {
        if (node.isTextblock) for (let i = 0; i <= node.content.size; i++) out.push(pos + 1 + i);
      });
      return out;
    };
    for (let i = 0; i < 2; i++) {
      const [a = 1, b = 2] = [textAt()[random(textAt().length)], textAt()[random(textAt().length)]].sort((x = 0, y = 0) => x - y);
      if (a < b) state = run(state, addComment(`c${i}`, { from: a, to: b }));
    }
    // What each edit left, so each undo can be checked against the one before it.
    const seen = [all(state)];
    for (let step = 0; step < 8; step++) {
      const at = textAt();
      const a = at[random(at.length)] ?? 1;
      const b = at[Math.min(at.length - 1, at.indexOf(a) + random(8))] ?? a;
      let tr = history.isolate(state.tr, "before");
      const kind = random(4);
      if (kind === 0 && a < b) tr = tr.delete(a, b);
      else if (kind === 1) tr = tr.insertText("xy", a);
      else if (kind === 2) tr = tr.insertText("Q", a, b);
      else tr = tr.split(a);
      state = apply(state, tr);
      seen.push(all(state));
    }
    for (let i = seen.length - 2; i >= 0; i--) {
      state = run(state, undo);
      expect(all(state), `round ${round}, undo to ${i}`).toEqual(seen[i]);
    }
    for (let i = 1; i < seen.length; i++) {
      state = run(state, redo);
      expect(all(state), `round ${round}, redo to ${i}`).toEqual(seen[i]);
    }
  }
});
