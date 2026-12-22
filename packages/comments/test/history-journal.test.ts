import { stateOf } from "@editor-components/test-utils";
import { basicSetup } from "@editor-components/basic";
import { type Command, union } from "@editor-components/core";
import { redo, undo } from "@editor-components/core";
import { history } from "@editor-components/extensions/history";
import { type EditorState, TextSelection, type Transaction } from "prosemirror-state";
import { splitBlock } from "prosemirror-commands";
import { describe, expect, test } from "vitest";
import { commentsOf, comments } from "../src";

const extension = union(basicSetup(), comments());

const apply = (state: EditorState, tr: Transaction) => state.apply(tr);
const run = (state: EditorState, command: Command) => {
  let next = state;
  command(state, (tr) => (next = next.apply(tr)));
  return next;
};
const all = (state: EditorState) => commentsOf(state).comments.map(({ id, from, to }) => `${id} ${from}-${to}`);

/** Enter over a selection, as splitBlock does it: one transaction that deletes then splits. */
const enterOver = (state: EditorState, from: number, to: number, close: boolean) => {
  const selected = state.apply((close ? history.isolate(state.tr) : state.tr).setSelection(TextSelection.create(state.doc, from, to)));
  return run(selected, splitBlock);
};

describe("Enter over a selection twice, undone, restores the comment", () => {
  for (const close of [true, false])
    test(`${close ? "separate" : "grouped"} history events`, () => {
      let state = stateOf(extension, ({ doc, p }) => doc(p("0123456789abcdef")));
      state = run(state, comments.add("c", { from: 3, to: 14 }));
      const start = all(state);
      const seen = [start];
      state = enterOver(state, 5, 7, close);
      seen.push(all(state));
      state = enterOver(state, 10, 12, close);
      seen.push(all(state));
      if (close) {
        state = run(state, undo);
        expect(all(state), "first undo").toEqual(seen[1]);
        state = run(state, undo);
      } else for (let i = 0; i < 5 && state.doc.textContent !== "0123456789abcdef"; i++) state = run(state, undo);
      expect(state.doc.textContent).toBe("0123456789abcdef");
      expect(all(state)).toEqual(start);
    });
});

test("random selection replacements undo and redo the anchors", () => {
  // random edits replacing a selection (Enter, typing), grouped or not, undo back to the anchors and redo forward to them
  let seed = 11;
  const random = (n: number) => {
    seed = (seed * 1103515245 + 12345) % 2 ** 31;
    return Math.floor((seed / 2 ** 31) * n);
  };
  const failures: string[] = [];
  for (let round = 0; round < 400; round++) {
    let state = stateOf(extension, ({ doc, p }) => doc(p("abc de fgh"), p("ij abc de"), p("fgh ij")));
    const textAt = () => {
      const out: number[] = [];
      state.doc.descendants((node, pos) => {
        if (node.isTextblock) for (let i = 0; i <= node.content.size; i++) out.push(pos + 1 + i);
      });
      return out;
    };
    for (let i = 0; i < 2; i++) {
      const at = textAt();
      const [a = 1, b = 2] = [at[random(at.length)], at[random(at.length)]].sort((x = 0, y = 0) => x - y);
      if (a < b) state = run(state, comments.add(`c${i}`, { from: a, to: b }));
    }
    const close = random(2) === 0;
    const initial = state.doc.textContent;
    const seen = [all(state)];
    const log: string[] = [];
    for (let step = 0; step < 4; step++) {
      const at = textAt();
      const a = at[random(at.length)] ?? 1;
      const b = at[Math.min(at.length - 1, at.indexOf(a) + random(6))] ?? a;
      const kind = random(2);
      log.push(`${kind ? "type" : "enter"} ${a}-${b}`);
      const base = close ? history.isolate(state.tr) : state.tr;
      state = apply(state, base.setSelection(TextSelection.create(state.doc, a, b)));
      if (kind === 0) state = run(state, splitBlock);
      else state = apply(state, state.tr.insertText("Q"));
      seen.push(all(state));
    }
    if (close) {
      for (let i = seen.length - 2; i >= 0; i--) {
        state = run(state, undo);
        if (JSON.stringify(all(state)) !== JSON.stringify(seen[i])) {
          failures.push(`round ${round} separate [${log.join("; ")}] undo to ${i}: ${JSON.stringify(all(state))} vs ${JSON.stringify(seen[i])}`);
          break;
        }
      }
    } else {
      // prosemirror-history groups only adjacent edits: undo until the document is back.
      while (undo(state)) state = run(state, undo);
      if (state.doc.textContent !== initial) failures.push(`round ${round}: doc not back`);
      if (JSON.stringify(all(state)) !== JSON.stringify(seen[0]))
        failures.push(`round ${round} grouped [${log.join("; ")}]: ${JSON.stringify(all(state))} vs ${JSON.stringify(seen[0])}`);
      for (let i = 0; i < 8; i++) state = run(state, redo);
      if (JSON.stringify(all(state)) !== JSON.stringify(seen.at(-1)))
        failures.push(`round ${round} grouped redo [${log.join("; ")}]: ${JSON.stringify(all(state))} vs ${JSON.stringify(seen.at(-1))}`);
    }
  }
  expect(failures.length, failures.slice(0, 4).join("\n")).toBe(0);
});

test("Enter over overlapping selections undoes to the original", () => {
  // Enter over two overlapping selections in one history event, undone, puts the comment back as it was, not one longer
  let state = stateOf(extension, ({ doc, p }) => doc(p("abc de fgh"), p("ij abc de"), p("fgh ij")));
  state = run(state, comments.add("c1", { from: 14, to: 20 }));
  const sel = (s: EditorState, a: number, b: number) => s.apply(s.tr.setSelection(TextSelection.create(s.doc, a, b)));
  state = run(sel(state, 10, 16), splitBlock);
  state = run(sel(state, 12, 17), splitBlock);
  const log = [all(state)];
  while (undo(state)) {
    state = run(state, undo);
    log.push(all(state));
  }
  expect(state.doc.toString()).toBe('doc(paragraph("abc de fgh"), paragraph("ij abc de"), paragraph("fgh ij"))');
  expect(all(state), JSON.stringify(log)).toEqual(["c1 14-20"]);
});
