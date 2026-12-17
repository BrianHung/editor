import { isRemoteTransaction } from "@editor-components/core/binding";
import { changedMapping, isUndoRedo, skipsHistory } from "@editor-components/core/internal";

import type { Node } from "prosemirror-model";
import type { EditorState, Transaction } from "prosemirror-state";
import { Mapping, type Step } from "prosemirror-transform";
import { anchorsOf, type CommentAnchor, type CommentRange, comment, item, mapAnchor } from "./anchor";

/**
 * The documents this peer's own edits went through, oldest first, and where each comment was in
 * each; `at` is the current one. An undo or redo that brings back one of these documents brings
 * back its anchors, exactly: putting back what was cut, which mapping alone can't, is only a guess
 * when equal content is put back in more than one place. `edits[i]` are the steps from `docs[i]`
 * to `docs[i + 1]`. Another peer's edits, and this one's kept out of the history, are `others`,
 * from `docs[at]` to `head`; before the journal is read again its documents are rebased over them,
 * as prosemirror-history rebases its events, so an undo after them still finds its document.
 */
export interface Journal {
  docs: readonly Entry[];
  edits: readonly Edit[];
  at: number;
  others: Mapping | null;
  head: Node | null;
}

interface Entry {
  doc: Node;
  anchors: ReadonlyMap<string, CommentAnchor>;
}

/** Steps, and the document before each. */
interface Edit {
  steps: readonly Step[];
  docs: readonly Node[];
}

/** At most this many documents are kept, as prosemirror-history keeps 100 events. */
const MAX_ENTRIES = 100;

export const emptyJournal: Journal = { docs: [], edits: [], at: -1, others: null, head: null };

/**
 * `path`, steps from `docs[at]`, rebased over `others`, from there to `head`: each step mapped past
 * the inverses of those before it, the others' maps and the rebased ones before it, which mirror
 * those inverses, as prosemirror-history and prosemirror-collab do it. Returns, after each step, the
 * document and a mapping from the step's own document to the rebased one.
 */
function rebasePath(path: readonly Step[], others: Mapping, head: Node) {
  const mapping = new Mapping();
  for (let i = path.length - 1; i >= 0; i--) mapping.appendMap(item(path, i).getMap().invert());
  mapping.appendMapping(others);
  let doc = head;
  const out: { doc: Node; step: Step | null; map: Mapping }[] = [];
  path.forEach((step, i) => {
    const inverse = path.length - 1 - i;
    const mapped = step.map(mapping.slice(inverse + 1));
    const result = mapped?.apply(doc);
    let applied: Step | null = null;
    if (mapped && result?.doc) {
      doc = result.doc;
      mapping.appendMap(mapped.getMap(), inverse);
      applied = mapped;
    }
    out.push({ doc, step: applied, map: mapping.slice(inverse, mapping.maps.length) });
  });
  return out;
}

/**
 * The journal brought up to now: its documents rebased over `others`, to `head`, each entry's
 * document as the history would bring it back now and its anchors mapped there, and its current
 * entry holding `anchors`, as they are now (a comment added or moved since it was recorded too).
 */
function rebase(journal: Journal, anchors: readonly CommentRange[]): Journal {
  const { docs, edits, at, others, head } = journal;
  if (!others || !head) return { ...journal, docs: docs.map((entry, i) => (i === at ? { ...entry, anchors: anchorsOf(anchors) } : entry)) };
  const entryAt = (i: number, doc: Node, map: Mapping): Entry => ({
    doc,
    anchors: new Map([...item(docs, i).anchors].map(([id, a]) => [id, mapAnchor(a, map)] as const)),
  });
  // Back to the first: each edit's steps undone, last first.
  const back: Step[] = [];
  const backEnds: number[] = [];
  for (let i = at - 1; i >= 0; i--) {
    const edit = item(edits, i);
    for (let j = edit.steps.length - 1; j >= 0; j--) back.push(item(edit.steps, j).invert(item(edit.docs, j)));
    backEnds[i] = back.length;
  }
  const backward = rebasePath(back, others, head);
  // On to the last, for redo.
  const forth: Step[] = [];
  const forthEnds: number[] = [];
  for (let i = at; i < edits.length; i++) {
    forth.push(...item(edits, i).steps);
    forthEnds[i + 1] = forth.length;
  }
  const forward = rebasePath(forth, others, head);
  const reached = (path: ReturnType<typeof rebasePath>, end: number) => (end === 0 ? { doc: head, map: new Mapping() } : item(path, end - 1));
  const nextDocs: Entry[] = docs.map((_, i) => {
    if (i === at) return { doc: head, anchors: anchorsOf(anchors) };
    const { doc, map } = reached(i < at ? backward : forward, i < at ? item(backEnds, i) : item(forthEnds, i));
    return entryAt(i, doc, map);
  });
  const nextEdits: Edit[] = edits.map((_, i) => {
    if (i >= at) {
      const from = i === at ? 0 : item(forthEnds, i);
      const steps = forward.slice(from, forthEnds[i + 1]);
      const before = [from === 0 ? head : item(forward, from - 1).doc, ...steps.map((s) => s.doc)];
      return { steps: steps.flatMap((s) => (s.step ? [s.step] : [])), docs: steps.flatMap((s, k) => (s.step ? [item(before, k)] : [])) };
    }
    // From entry i to i + 1: the rebased undo steps between them, inverted, last first.
    const from = i + 1 === at ? 0 : item(backEnds, i + 1);
    const to = item(backEnds, i);
    const steps: Step[] = [];
    const stepDocs: Node[] = [];
    for (let k = to - 1; k >= from; k--) {
      const step = item(backward, k).step;
      if (!step) continue;
      const before = k === 0 ? head : item(backward, k - 1).doc;
      steps.push(step.invert(before));
      stepDocs.push(item(backward, k).doc);
    }
    return { steps, docs: stepDocs };
  });
  return { docs: nextDocs, edits: nextEdits, at, others: null, head };
}

/** The journal after `tr`, which took the anchors from `before` to `after`. */
export function record(journal: Journal, tr: Transaction, state: EditorState, before: readonly CommentRange[], after: readonly CommentRange[]): Journal {
  // With no comments, an undo has no anchors to put back: nothing to keep, or rebase, as text is typed.
  if (!tr.docChanged || (!before.length && !after.length)) return tr.docChanged ? emptyJournal : journal;
  const follows = journal.docs.length > 0 && journal.head === tr.before;
  if (!isUndoRedo(tr, state) && (skipsHistory(tr) || isRemoteTransaction(tr, state))) {
    if (!follows) return emptyJournal;
    const others = new Mapping();
    if (journal.others) others.appendMapping(journal.others);
    others.appendMapping(changedMapping(tr));
    return { ...journal, others, head: tr.doc };
  }
  // Its current entry is `tr`'s document before, with the anchors there.
  const current: Journal = follows
    ? rebase(journal, before)
    : { docs: [{ doc: tr.before, anchors: anchorsOf(before) }], edits: [], at: 0, others: null, head: tr.before };
  return isUndoRedo(tr, state) ? stepBefore(current, tr, after) : stepAfter(current, tr, after);
}

/** `current` cut after its current entry, then `tr`'s document as the next. */
function stepAfter(current: Journal, tr: Transaction, after: readonly CommentRange[]): Journal {
  const docs = [...current.docs.slice(0, current.at + 1), { doc: tr.doc, anchors: anchorsOf(after) }];
  const edits = [...current.edits.slice(0, current.at), { steps: tr.steps, docs: tr.docs }];
  const over = Math.max(0, docs.length - (MAX_ENTRIES + 1));
  return { docs: docs.slice(over), edits: edits.slice(over), at: docs.length - 1 - over, others: null, head: tr.doc };
}

/**
 * `current` from its current entry on, with `tr`'s document, which an undo or redo brought back and
 * the journal doesn't have, before it: the edit between is `tr` taken back. The undo went past the
 * entries before, one history event it took back whole that began before the journal did (a comment
 * added while typing), so history can't bring those back; the way forward from here it can. An undo
 * the journal didn't follow (the first since a comment was added) starts it so, and `recall` looks
 * both ways, so a redo it didn't follow does too.
 */
function stepBefore(current: Journal, tr: Transaction, after: readonly CommentRange[]): Journal {
  const last = tr.steps.length - 1;
  const back: Edit = {
    steps: tr.steps.map((_, k) => item(tr.steps, last - k).invert(item(tr.docs, last - k))),
    // Before each inverted step, the document after the step it inverts.
    docs: [tr.doc, ...tr.docs.slice(1).reverse()],
  };
  return {
    docs: [{ doc: tr.doc, anchors: anchorsOf(after) }, ...current.docs.slice(current.at)].slice(0, MAX_ENTRIES + 1),
    edits: [back, ...current.edits.slice(current.at)].slice(0, MAX_ENTRIES),
    at: 0,
    others: null,
    head: tr.doc,
  };
}

/** The document `tr` (an undo or redo) brought back, nearest the current one, and its anchors put back on the comments. */
export function recall(
  journal: Journal,
  tr: Transaction,
  before: readonly CommentRange[],
  comments: readonly CommentRange[],
): { journal: Journal; comments: readonly CommentRange[] } | null {
  if (journal.head !== tr.before) return null;
  const { docs, at, edits } = rebase(journal, before);
  let found = -1;
  for (let i = at - 1; i >= 0 && found < 0; i--) if (docs[i]?.doc.eq(tr.doc)) found = i;
  for (let i = at + 1; i < docs.length && found < 0; i++) if (docs[i]?.doc.eq(tr.doc)) found = i;
  const entry = docs[found];
  if (!entry) return null;
  const back = comments.map((c) => {
    const was = entry.anchors.get(c.id);
    return was && (was.from !== c.from || was.to !== c.to) ? comment(was) : c;
  });
  return {
    journal: { docs: docs.map((d, i) => (i === found ? { ...d, doc: tr.doc } : d)), edits, at: found, others: null, head: tr.doc },
    comments: back,
  };
}

/** The journal without `id`'s anchors, for a comment added, moved or removed: undo doesn't take that back. */
export const forget = (journal: Journal, id: string): Journal => ({
  ...journal,
  docs: journal.docs.map((d) => (d.anchors.has(id) ? { ...d, anchors: new Map([...d.anchors].filter(([other]) => other !== id)) } : d)),
});
