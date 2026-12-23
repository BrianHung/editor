import { basicSetup } from "@editor-components/basic";
import { characterCountOf, characterCount } from "@editor-components/character-count";
import { type Command, createState, deleteBackward, enter, type Extension, mode, redo, toggleMark, undo, union } from "@editor-components/core";
import { bold } from "@editor-components/extensions/bold";
import { doc } from "@editor-components/extensions/doc";
import { history, type HistoryOptions } from "@editor-components/extensions/history";
import { paragraph } from "@editor-components/extensions/paragraph";
import { suggestions, review } from "@editor-components/review";
import { type Builders, setup } from "@editor-components/test-utils";
import type { Node } from "prosemirror-model";
import { EditorState, TextSelection } from "prosemirror-state";
import { afterEach, beforeEach, vi } from "vitest";
import { type Action, fuzz, numbers, pick, random } from "./kit";

// Every undo grouping, beside the features that read what a transaction is: the character limit and
// the suggest mode each let an IME's text through and hold every other edit to their rule, so a
// grouping that marks an edit the way an IME's is marked would take it past them. For each grouping,
// with edits, pauses longer than the grouping's delay, undo and redo:
//
// - an IME's text goes in whole, as typed: past the limit, and unmarked in the suggest mode until
//   its composition ends;
// - with a limit, no edit but an IME's or an undo's takes the document past it, or further past;
// - in the suggest mode, nothing typed or composed survives rejecting every suggestion, and an undo
//   leaves what rejecting gives as it was;
// - undoing everything gives back the document the run started with.

const START = ({ doc, p }: Builders) => doc(p("One two"), p("Three"));
const LIMIT = 16;
const DELAY = 500;

/** ProseMirror's grouping alone, the built-in splits, and one of your own that starts an event with every edit. */
const GROUPINGS: Record<string, HistoryOptions["split"]> = { nearby: undefined, ...history.split, always: () => true };

const EDITS: Record<string, Command> = {
  type: (state, dispatch) => (dispatch?.(state.tr.insertText("a")), true),
  space: (state, dispatch) => (dispatch?.(state.tr.insertText(" ")), true),
  enter,
  backspace: deleteBackward,
  bold: toggleMark("strong"),
};
const KINDS = [...Object.keys(EDITS), "select", "pause", "undo", "redo", "compose"];

function generate(seed: number): Action[] {
  const next = random(seed);
  return [{ kind: "setup", at: numbers(next, 2) }, ...Array.from({ length: 30 }, () => ({ kind: pick(KINDS, next()) ?? "type", at: numbers(next) }))];
}

const settler = createState(union(basicSetup(), suggestions(), mode({ mode: "edit" })));

/** `page` with every suggestion accepted, or rejected. */
function settled(page: Node, accept: boolean): Node {
  let state = EditorState.create({ doc: page, plugins: settler.plugins });
  (accept ? review.acceptAll : review.rejectAll)(state, (tr) => void (state = state.apply(tr)));
  return state.doc;
}

async function execute(actions: Action[]) {
  const [first, ...rest] = actions;
  const [g = 0, f = 0] = first?.kind === "setup" ? first.at : [];
  const name = pick(Object.keys(GROUPINGS), g) ?? "nearby";
  const suggesting = f < 0.5;
  const feature: Extension = suggesting ? union(suggestions(), mode({ mode: "suggest" })) : characterCount({ maxCharacters: LIMIT });
  const { view } = setup(union(doc(), paragraph(), bold(), history({ split: GROUPINGS[name], newGroupDelay: DELAY }), feature), START);
  const start = view.state.doc;
  const rejected = () => settled(view.state.doc, false);
  const fail = (what: string, why: string) => {
    throw new Error(`${name}, ${suggesting ? "suggesting" : "limited"}, ${what}: ${why}\n${view.state.doc}`);
  };

  for (const { kind, at } of first?.kind === "setup" ? rest : actions) {
    const [p = 0, q = 0] = at;
    const before = suggesting ? { characters: 0, rejected: rejected() } : { characters: characterCountOf(view.state).characters, rejected: start };
    if (kind === "pause") vi.setSystemTime(Date.now() + DELAY * 2);
    else if (kind === "select") {
      const page = view.state.doc;
      const pos = (n: number) => page.resolve(Math.floor(n * (page.content.size + 1)));
      view.dispatch(view.state.tr.setSelection(TextSelection.between(pos(Math.min(p, q)), pos(Math.max(p, q)))));
    } else if (kind === "undo") undo(view.state, view.dispatch, view);
    else if (kind === "redo") redo(view.state, view.dispatch, view);
    // An IME's text, which the view numbers from 1; the suggest mode records it once the view stops composing.
    else if (kind === "compose") {
      const typed = view.state.tr.insertText("你").doc;
      view.dispatch(view.state.tr.insertText("你").setMeta("composition", 1));
      if (!view.state.doc.eq(typed)) fail(kind, `the composed text went in as ${view.state.doc}, not as typed: ${typed}`);
    } else EDITS[kind]?.(view.state, view.dispatch, view);
    await new Promise<void>((resolve) => queueMicrotask(resolve));
    view.state.doc.check();

    if (suggesting) {
      if (/a|你/.test(rejected().textContent)) fail(kind, "typed text survives rejecting every suggestion");
      if (kind === "undo" && !rejected().eq(before.rejected)) fail(kind, "an undo changed what rejecting gives");
    } else if (kind !== "compose" && kind !== "undo" && kind !== "redo") {
      const characters = characterCountOf(view.state).characters;
      if (characters > Math.max(LIMIT, before.characters)) fail(kind, `${characters} characters, past the limit of ${LIMIT} from ${before.characters}`);
    }
  }
  while (undo(view.state, view.dispatch, view));
  await new Promise<void>((resolve) => queueMicrotask(resolve));
  const back = suggesting ? settled(view.state.doc, true) : view.state.doc;
  if (!back.eq(start)) fail("undo all", `left ${back}, not ${start}`);
  view.destroy();
}

beforeEach(() => vi.useFakeTimers({ toFake: ["Date"] }));
afterEach(() => vi.useRealTimers());

fuzz("undo grouping: no grouping takes an edit past the character limit or outside the suggest mode, and undo takes every edit back", {
  runs: 300,
  generate,
  execute,
});
