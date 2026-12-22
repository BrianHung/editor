import { stateOf } from "@editor-components/test-utils";
import { basicSetup } from "@editor-components/basic";
import { type Command, union } from "@editor-components/core";
import { splitBlock } from "prosemirror-commands";
import { undo } from "@editor-components/core";
import { history } from "@editor-components/extensions/history";
import { type EditorState, TextSelection } from "prosemirror-state";
import { expect, test } from "vitest";
import { commentsOf, comments } from "../src";

const extension = union(basicSetup(), comments());
const run = (state: EditorState, command: Command) => {
  let next = state;
  command(state, (tr) => (next = next.apply(tr)));
  return next;
};
const all = (state: EditorState) =>
  commentsOf(state)
    .comments.filter((c) => c.id !== "z")
    .map(({ id, from, to }) => `${id} ${from}-${to}`);
/** What an app does with `onChange`: store the anchors, then load them back with `comments.set`. */
/** An app that stores the anchors, with one of its own (a note it moved: `z`) changed, and loads them back. */
let flip = false;
const reload = (state: EditorState) => {
  flip = !flip;
  const anchors = commentsOf(state)
    .comments.filter((c) => c.id !== "z")
    .map(({ id, from, to }) => ({ id, from, to }));
  return run(state, comments.set([...anchors, { id: "z", from: 1, to: flip ? 2 : 1 }]));
};

function failures(loading: boolean) {
  let seed = 11;
  const random = (n: number) => {
    seed = (seed * 1103515245 + 12345) % 2 ** 31;
    return Math.floor((seed / 2 ** 31) * n);
  };
  const out: string[] = [];
  for (let round = 0; round < 400; round++) {
    let state = stateOf(extension, ({ doc, p }) => doc(p("abc de fgh"), p("ij abc de"), p("fgh ij")));
    const textAt = () => {
      const at: number[] = [];
      state.doc.descendants((node, pos) => {
        if (node.isTextblock) for (let i = 0; i <= node.content.size; i++) at.push(pos + 1 + i);
      });
      return at;
    };
    for (let i = 0; i < 2; i++) {
      const at = textAt();
      const [a = 1, b = 2] = [at[random(at.length)], at[random(at.length)]].sort((x = 0, y = 0) => x - y);
      if (a < b) state = run(state, comments.add(`c${i}`, { from: a, to: b }));
    }
    const seen = [all(state)];
    for (let step = 0; step < 4; step++) {
      const at = textAt();
      const a = at[random(at.length)] ?? 1;
      const b = at[Math.min(at.length - 1, at.indexOf(a) + random(6))] ?? a;
      const kind = random(2);
      state = state.apply(history.isolate(state.tr).setSelection(TextSelection.create(state.doc, a, b)));
      if (kind === 0) state = run(state, splitBlock);
      else state = state.apply(state.tr.insertText("Q"));
      if (loading) state = reload(state);
      seen.push(all(state));
    }
    for (let i = seen.length - 2; i >= 0; i--) {
      state = run(state, undo);
      if (JSON.stringify(all(state)) !== JSON.stringify(seen[i])) {
        out.push(`round ${round} undo to ${i}: ${JSON.stringify(all(state))} vs ${JSON.stringify(seen[i])}`);
        break;
      }
    }
  }
  return out;
}

// comments.set that changes one anchor empties the whole undo journal (`journal = emptyJournal`),
// where comments.add and comments.remove `forget` only the id they touch: the other comments lose what undo puts back.
test("reloading with one anchor changed keeps the others' undo", () => {
  // loading anchors back with one other anchor changed doesn't change what undo puts back for the rest
  expect(failures(false)).toEqual([]);
  const loaded = failures(true);
  expect(loaded.length, loaded.slice(0, 3).join("\n")).toBe(0);
});
