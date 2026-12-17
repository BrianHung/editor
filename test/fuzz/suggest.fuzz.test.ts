import { defineBasicExtension } from "@editor-components/basic";
import {
  addEffects,
  createState,
  defineMode,
  definePlugin,
  deleteBackward,
  enter,
  type Extension,
  setBlockType,
  toggleMark,
  undo,
  union,
} from "@editor-components/core";
import { remoteEffect } from "@editor-components/core/internal";
import { acceptAllChanges, blocksReplacedReasons, changesOf, defineSuggestions, type ReplacedBlocks, rejectAllChanges } from "@editor-components/review";
import { setup } from "@editor-components/test-utils";
import type { Node } from "prosemirror-model";
import { collab, getVersion, receiveTransaction, sendableSteps } from "prosemirror-collab";
import { type Command, EditorState, type Selection, TextSelection, type Transaction } from "prosemirror-state";
import { Step } from "prosemirror-transform";
import { type Action, fuzz, numbers, pick, random } from "./kit";

// The suggest mode records each edit as marks to accept or reject, while a peer shares the document
// over prosemirror-collab: it types while this author composes (in other blocks: two edits of one
// block at once conflict however they are recorded) or deletes what was composed. After any edit,
// compositions and undos included:
//
// - the document is valid, and the suggestions the editor lists are those a fresh read finds;
// - nothing this author types survives rejecting every suggestion, and an edit or an undo of theirs
//   leaves what rejecting gives as it was: no edit of theirs lands outside a suggestion;
// - accepting every suggestion gives what accepting would give had the edit been made directly
//   (an edit into struck text is refused, and changes nothing);
// - rejecting every suggestion leaves the peer no more of its letters than it typed: no step of its
//   own comes back as this author's;
// - once the two have synced they hold one document, and undoing all of this author's edits leaves
//   none of their text in it.

const START = "<h2>Title</h2><p>One two</p><ul><li><p>Three</p></li></ul><p>Four five</p>";
/** What this author types and composes, and what the peer types: neither is in the start. */
const OURS = /[a你]/g;
const PEERS = /b/g;

/** Each edit recorded as its blocks replaced says why, and only a throw carries the library's error. */
const replaced: ReplacedBlocks[] = [];
const suggesting = (clientID: string): Extension =>
  union(
    defineBasicExtension(),
    defineSuggestions({ onBlocksReplaced: (why) => replaced.push(why) }),
    defineMode({ mode: "suggest" }),
    definePlugin(() => collab({ clientID })),
  );

/** `doc` with every suggestion accepted, or rejected. */
function settled(doc: Node, accept: boolean): Node {
  let state = EditorState.create({ doc, plugins: settler.plugins });
  (accept ? acceptAllChanges : rejectAllChanges)(state, (tr) => void (state = state.apply(tr)));
  return state.doc;
}
const settler = createState(union(defineBasicExtension(), defineSuggestions(), defineMode({ mode: "edit" })));

const count = (text: string, letters: RegExp) => text.match(letters)?.length ?? 0;

/** A range in `doc` from two numbers in [0, 1), from text to text. */
function rangeIn(doc: Node, a: number, b: number): Selection {
  const at = (n: number) => doc.resolve(Math.floor(n * (doc.content.size + 1)));
  return TextSelection.between(at(Math.min(a, b)), at(Math.max(a, b)));
}

/** This author's edits, each a command on the selection; undo is apart, as it is never recorded. */
const EDITS: Record<string, (at: number[]) => Command> = {
  type: () => (state, dispatch) => (dispatch?.(state.tr.insertText("a")), true),
  delete: () => (state, dispatch) => !state.selection.empty && (dispatch?.(state.tr.deleteSelection()), true),
  enter: () => enter,
  backspace: () => deleteBackward,
  bold: () => toggleMark("strong"),
  heading: ([, , n = 0]) => (n < 0.5 ? setBlockType("heading", { level: 2 }) : setBlockType("paragraph")),
};
const KINDS = [...Object.keys(EDITS), "undo", "compose", "sync"];

function generate(seed: number): Action[] {
  const next = random(seed);
  return Array.from({ length: 30 }, () => ({ kind: pick(KINDS, next())!, at: numbers(next) }));
}

async function execute(actions: Action[]) {
  const content = START;
  const a = setup(suggesting("a"), content);
  const { view } = a;
  let b = createState(
    union(
      defineBasicExtension(),
      defineSuggestions(),
      definePlugin(() => collab({ clientID: "b" })),
    ),
    { content },
  );
  // The authority's log of steps, in order.
  const log: { step: Step; client: string | number }[] = [];
  const send = (state: EditorState) => {
    const sendable = sendableSteps(state);
    if (sendable && getVersion(state) === log.length) for (const step of sendable.steps) log.push({ step, client: sendable.clientID });
  };
  const missed = (state: EditorState): Transaction => {
    const steps = log.slice(getVersion(state));
    const tr = receiveTransaction(
      state,
      steps.map(({ step }) => Step.fromJSON(state.schema, step.toJSON())),
      steps.map(({ client }) => client),
    );
    return addEffects(tr, remoteEffect.of(true));
  };
  // The peer hears what this author sent. Rejecting every suggestion leaves no more of its letters
  // than it typed: a step of its own sent back as this author's would bring one in again.
  let typed = 0;
  let deleted = 0;
  const peerReceives = () => {
    b = b.apply(missed(b));
    const held = count(settled(b.doc, false).textContent, PEERS);
    if (held > typed) throw new Error(`the peer typed ${typed} letters and holds ${held} on hearing this author:\n${b.doc}`);
  };
  // Until neither has a step the other lacks: the authority takes a peer's steps only once it has heard all before them.
  const sync = () => {
    for (let round = 0; round < 4; round++) {
      view.dispatch(missed(view.state));
      send(view.state);
      peerReceives();
      send(b);
    }
    view.dispatch(missed(view.state));
  };
  const check = (what: string) => {
    for (const { reason, message, error } of replaced.splice(0))
      if (message !== blocksReplacedReasons[reason] || (reason === "threw") !== error instanceof Error)
        throw new Error(`${what}: recorded as replaced, saying ${reason} ("${message}") with ${error}`);
    const { doc } = view.state;
    doc.check();
    const listed = changesOf(view.state);
    const fresh = changesOf(EditorState.create({ doc, plugins: view.state.plugins }));
    if (JSON.stringify(listed) !== JSON.stringify(fresh))
      throw new Error(`${what}: the suggestions listed are not the document's:\n${JSON.stringify(listed)}\n${JSON.stringify(fresh)}\n${doc}`);
    const rejected = settled(doc, false).textContent;
    if (count(rejected, OURS)) throw new Error(`${what}: this author's text survives rejecting every suggestion: "${rejected}"\n${doc}`);
  };
  // The peer's letter, unmarked, outside `from`–`to`'s top-level blocks: two edits at once on one
  // block conflict however they are recorded, as a block recorded replaced replaces the peer's text.
  const peerTypes = (at: number, from: number, to: number) => {
    const { doc } = b;
    const [$from, $to] = [doc.resolve(from), doc.resolve(to)];
    const [start, end] = [$from.posAtIndex($from.index(0), 0), $to.posAtIndex($to.indexAfter(0), 0)];
    const pos = rangeIn(doc, at, at).from;
    const $pos = doc.resolve(pos);
    if ((pos >= start && pos <= end) || $pos.node(1).marks.length) return;
    b = b.apply(b.tr.insert(pos, b.schema.text("b")));
    typed++;
    send(b);
  };
  const settle = () => new Promise<void>((resolve) => queueMicrotask(resolve));

  try {
    for (const { kind, at } of actions) {
      const [p = 0, q = 0, r = 0] = at;
      if (kind === "sync") {
        sync();
        check(kind);
        continue;
      }
      view.dispatch(view.state.tr.setSelection(rangeIn(view.state.doc, p, kind === "enter" || kind === "backspace" || (kind === "type" && r < 0.5) ? p : q)));
      const rejectedBefore = settled(view.state.doc, false);
      if (kind === "undo") {
        a.run(undo);
        check(kind);
        const rejected = settled(view.state.doc, false);
        if (!rejected.eq(rejectedBefore)) throw new Error(`undo changed what rejecting gives:\n${rejectedBefore}\n${rejected}`);
        continue;
      }
      if (kind === "compose") {
        // An IME's text goes in as typed, and is recorded once it ends. Meanwhile the peer types
        // elsewhere, or deletes what it typed (which stays deleted), and this author hears of it.
        const ours = count(view.state.doc.textContent, OURS);
        if (r < 0.5) sync();
        const { from, to } = view.state.selection;
        const edits = typed + deleted;
        view.dispatch(view.state.tr.insertText("你").setMeta("composition", 1));
        if (r < 0.3) peerTypes(q, from, to);
        // Only text it typed at a cursor: where it replaced a range, the peer's deletion and the
        // record's taking the range back conflict, as any two edits of one range at once do.
        else if (r < 0.5 && from === to) {
          sync();
          const $at = b.doc.resolve(Math.min(from + 1, b.doc.content.size));
          if ($at.parent.isTextblock && b.doc.textBetween(from, from + 1) === "你") {
            b = b.apply(b.tr.delete(from, from + 1));
            deleted++;
          }
          send(b);
        }
        view.dispatch(missed(view.state));
        const composed = view.state.doc;
        await settle();
        check(kind);
        const peerEdited = typed + deleted !== edits;
        if (!peerEdited && !settled(view.state.doc, false).eq(rejectedBefore))
          throw new Error(`compose: the record changed what rejecting gives:\n${composed}\n${view.state.doc}`);
        // Refused, as typing into struck text is, it leaves nothing of what it composed.
        const refused = count(view.state.doc.textContent, OURS) === ours;
        if (!refused && !settled(view.state.doc, true).eq(settled(composed, true)))
          throw new Error(`compose: accepting the record differs from accepting the text as composed:\n${composed}\n${view.state.doc}`);
        continue;
      }
      const before = view.state;
      let made: Transaction | null = null;
      EDITS[kind]!(at)(before, (tr) => void (made = tr));
      if (!made) continue;
      view.dispatch(made);
      await settle();
      check(kind);
      const raw: Transaction = made;
      const rejected = settled(view.state.doc, false);
      if (!rejected.eq(rejectedBefore)) throw new Error(`${kind}: the edit changed what rejecting gives:\n${before.doc}\n${view.state.doc}`);
      if (!view.state.doc.eq(before.doc) && !settled(view.state.doc, true).eq(settled(raw.doc, true)))
        throw new Error(`${kind}: accepting the record differs from accepting the edit:\n${before.doc}\nmade ${raw.doc}\nrecorded ${view.state.doc}`);
    }
    sync();
    if (JSON.stringify(view.state.doc.toJSON()) !== JSON.stringify(b.doc.toJSON())) throw new Error(`synced, the two differ:\n${view.state.doc}\n${b.doc}`);
    while (undo(view.state, view.dispatch, view)) await settle();
    const left = count(view.state.doc.textContent, OURS);
    if (left) throw new Error(`after undoing every edit, ${left} of this author's letters are left:\n${view.state.doc}`);
  } finally {
    a.destroy();
  }
}

fuzz("suggest mode: no edit lands outside a suggestion, settling agrees with the edit, a peer's steps are never sent back, and undo takes it all back", {
  runs: 400,
  generate,
  execute,
  timeout: 180_000,
});
