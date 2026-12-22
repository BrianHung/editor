import { basicSetup } from "@editor-components/basic";
import { markSpecs, union } from "@editor-components/core";
import { collabPeers } from "@editor-components/test-utils";
import { splitBlock } from "prosemirror-commands";
import { undo } from "@editor-components/core";
import { type EditorState, TextSelection, type Transaction } from "prosemirror-state";
import { describe, expect, test } from "vitest";
import { commentsOf, comments } from "../src";

const extension = union(basicSetup(), comments());
const all = (state: EditorState) => commentsOf(state).comments.map(({ id, from, to }) => `${id} ${from}-${to}`);

type Peer = NonNullable<ReturnType<typeof collabPeers>["peers"][number]>;

/** `peer` runs a command as a keypress would: one transaction. */
const press = (peer: Peer, command: (state: EditorState, dispatch: (tr: Transaction) => void) => boolean) =>
  peer.edit((s) => {
    let out: Transaction | undefined;
    command(s, (tr) => (out = tr));
    return out ?? s.tr;
  });
const enterOver = (peer: Peer, from: number, to: number) => {
  peer.edit((s) => s.tr.setSelection(TextSelection.create(s.doc, from, to)));
  press(peer, splitBlock);
};

describe("undo after a peer edit restores a comment, mapped", () => {
  for (const concurrent of [false, true])
    test(concurrent ? "the peer's edit concurrent with this one's" : "the peer's edit after this one's", () => {
      const { peers, sync } = collabPeers(({ doc, p }) => doc(p("abc de fgh"), p("ij abc de"), p("fgh ij"), p("zzz")), { ada: extension, bob: extension });
      const [ada, bob] = peers as [Peer, Peer];
      press(ada, comments.add("c1", { from: 14, to: 20 }));
      // Two Enters over overlapping selections, one history event: the cut ends' text comes back twice.
      enterOver(ada, 10, 16);
      enterOver(ada, 12, 17);
      if (!concurrent) sync();
      // Bob types before the comment and after it.
      bob.edit((s) => s.tr.insertText("Q", 1));
      bob.edit((s) => s.tr.insertText("R", s.doc.content.size - 1));
      sync();
      while (undo(ada.state)) press(ada, undo);
      expect(ada.state.doc.toString()).toBe('doc(paragraph("Qabc de fgh"), paragraph("ij abc de"), paragraph("fgh ij"), paragraph("zzzR"))');
      expect(all(ada.state)).toEqual(["c1 15-21"]);
    });
});

test("random local and peer edits undo to marked positions", () => {
  // random edits here and a peer's there, then undo: each comment is back where a mark on its text is
  let seed = 3;
  const random = (n: number) => {
    seed = (seed * 1103515245 + 12345) % 2 ** 31;
    return Math.floor((seed / 2 ** 31) * n);
  };
  // The mark rides along with the text through the history, as an anchor should: where it is, is where the comment belongs.
  const marked = union(extension, markSpecs.of({ ref: { attrs: { id: { default: "" } }, inclusive: false, excludes: "", toDOM: () => ["span", 0] } }));
  const failures: string[] = [];
  for (let round = 0; round < 300; round++) {
    const { peers, sync } = collabPeers(({ doc, p }) => doc(p("abc de fgh"), p("ij abc de"), p("fgh ij"), p("zz abc")), { ada: marked, bob: marked });
    const [ada, bob] = peers as [Peer, Peer];
    const chars = (s: EditorState) => {
      const out: number[] = [];
      s.doc.descendants((node, pos) => {
        if (node.isText) for (let i = 0; i < node.nodeSize; i++) out.push(pos + i);
      });
      return out;
    };
    for (const id of ["c1", "c2"]) {
      // From before a character to after one in the same block.
      const at = chars(ada.state);
      const a = at[random(at.length)] ?? 1;
      const $a = ada.state.doc.resolve(a);
      const b = Math.min($a.end(), a + 1 + random(6));
      press(ada, comments.add(id, { from: a, to: b }));
      ada.edit((s) => s.tr.addMark(a, b, s.schema.marks.ref!.create({ id })).setMeta("addToHistory", false));
    }
    sync();
    const concurrent = random(2) === 0;
    const log: string[] = [];
    for (let step = 0; step < 1 + random(3); step++) {
      const at = chars(ada.state);
      const a = at[random(at.length)] ?? 1;
      const b = Math.min(ada.state.doc.resolve(a).end(), a + random(5));
      if (random(2)) {
        log.push(`enter ${a}-${b}`);
        enterOver(ada, a, b);
      } else {
        log.push(`type ${a}-${b}`);
        ada.edit((s) => s.tr.insertText("Q", a, b));
      }
    }
    if (!concurrent) sync();
    for (let step = 0; step < 1 + random(2); step++) {
      const at = chars(bob.state);
      const a = at[random(at.length)] ?? 1;
      const k = random(3);
      log.push(`bob ${["type", "split", "delete"][k]} ${a}`);
      bob.edit((s) => (k === 0 ? s.tr.insertText("x", a) : k === 1 ? s.tr.split(a) : s.tr.delete(a, Math.min(a + 2, s.doc.resolve(a).end()))));
    }
    sync();
    while (undo(ada.state)) press(ada, undo);
    for (const c of commentsOf(ada.state).comments) {
      let from = -1;
      let to = -1;
      ada.state.doc.descendants((node, pos) => {
        if (!node.isText || !node.marks.some((m) => m.type.name === "ref" && m.attrs.id === c.id)) return;
        if (from < 0) from = pos;
        to = pos + node.nodeSize;
      });
      if (from >= 0 && (c.from !== from || c.to !== to))
        failures.push(`round ${round} ${concurrent ? "concurrent" : "after"} [${log.join("; ")}] ${c.id}: ${c.from}-${c.to}, marked ${from}-${to}`);
    }
  }
  expect(failures.length, failures.slice(0, 5).join("\n")).toBe(0);
});
