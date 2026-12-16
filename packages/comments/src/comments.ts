import {
  addEffects,
  changedMapping,
  defineEffect,
  editorError,
  type Effect,
  effectsIn,
  effectValues,
  isRemoteTransaction,
  isUndoRedo,
  type KeptPosition,
  positionFinderOf,
  skipHistory,
  skipsHistory,
  transactionListeners,
  type TransactionUpdate,
} from "@editor-components/core";
import type { Node, Slice } from "prosemirror-model";
import { type Command, type EditorState, Plugin, PluginKey, type Transaction } from "prosemirror-state";
import { type Mappable, Mapping, type Step, type StepMap } from "prosemirror-transform";
import { Decoration, DecorationSet } from "prosemirror-view";

/** Where a comment is: a range of the document, by the id the app keeps its thread under. */
export interface CommentAnchor {
  id: string;
  from: number;
  to: number;
}

/** A comment's range as the editor holds it now, mapped through every edit since its anchor was set. */
export interface CommentRange extends CommentAnchor {
  /** Its text was deleted: the range has collapsed to the point where the text was. */
  orphaned: boolean;
}

/** What `commentsOf` returns. */
export interface CommentsState {
  /** Every comment, in the order they were added, orphaned ones included. */
  comments: readonly CommentRange[];
  /** The comment open for reading or replying, or null. */
  active: string | null;
}

interface PluginState extends CommentsState {
  decorations: DecorationSet;
  /** Content deleted from under each comment's ends, so undo can put the ends back with it. */
  cuts: ReadonlyMap<string, Cuts>;
  /** The anchors at each document this peer's edits went through, for undo and redo to put back. */
  journal: Journal;
}

/**
 * The documents this peer's own edits went through, oldest first, and where each comment was in
 * each; `at` is the current one. An undo or redo that brings back one of these documents brings
 * back its anchors, exactly: putting back what was cut, which mapping alone can't, is only a guess
 * when equal content is put back in more than one place. `edits[i]` are the steps from `docs[i]`
 * to `docs[i + 1]`. Another peer's edits, and this one's kept out of the history, are `others`,
 * from `docs[at]` to `head`; before the journal is read again its documents are rebased over them,
 * as prosemirror-history rebases its events, so an undo after them still finds its document.
 */
interface Journal {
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

/** `list[i]`, which the caller knows is there. */
function item<T>(list: readonly T[], i: number): T {
  const value = list[i];
  if (value === undefined) throw editorError("comments/no-item", `No item at ${i}`, { kind: RangeError });
  return value;
}

const emptyJournal: Journal = { docs: [], edits: [], at: -1, others: null, head: null };

const anchorsOf = (comments: readonly CommentRange[]) => new Map(comments.map((c) => [c.id, c] as const));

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
 * The journal with its documents rebased over `others`, to `head` and the anchors there: each
 * entry's document as the history would bring it back now, and its anchors mapped there.
 */
function rebase(journal: Journal, anchors: readonly CommentRange[]): Journal {
  const { docs, edits, at, others, head } = journal;
  if (!others || !head) return journal;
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
function record(journal: Journal, tr: Transaction, state: EditorState, before: readonly CommentRange[], after: readonly CommentRange[]): Journal {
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
  const current = follows ? rebase(journal, before) : emptyJournal;
  return follows && isUndoRedo(tr, state) ? stepBefore(current, tr, after) : stepAfter(current, tr, before, after);
}

/** `current` cut after its current entry, then `tr`'s document as the next. */
function stepAfter(current: Journal, tr: Transaction, before: readonly CommentRange[], after: readonly CommentRange[]): Journal {
  let docs = current.docs.slice(0, current.at + 1);
  let edits = current.edits.slice(0, current.at);
  if (docs.at(-1)?.doc !== tr.before) {
    docs = [{ doc: tr.before, anchors: anchorsOf(before) }];
    edits = [];
  }
  docs = [...docs, { doc: tr.doc, anchors: anchorsOf(after) }];
  edits = [...edits, { steps: tr.steps, docs: tr.docs }];
  const over = Math.max(0, docs.length - (MAX_CUTS + 1));
  return { docs: docs.slice(over), edits: edits.slice(over), at: docs.length - 1 - over, others: null, head: tr.doc };
}

/**
 * `current` from its current entry on, with `tr`'s document, which an undo brought back and the
 * journal doesn't have, before it: the edit between is `tr` taken back. The undo went past the
 * entries before, one history event it took back whole that began before the journal did (a comment
 * added while typing), so history can't bring those back; the way forward from here it can.
 */
function stepBefore(current: Journal, tr: Transaction, after: readonly CommentRange[]): Journal {
  const last = tr.steps.length - 1;
  const back: Edit = {
    steps: tr.steps.map((_, k) => item(tr.steps, last - k).invert(item(tr.docs, last - k))),
    // Before each inverted step, the document after the step it inverts.
    docs: [tr.doc, ...tr.docs.slice(1).reverse()],
  };
  return {
    docs: [{ doc: tr.doc, anchors: anchorsOf(after) }, ...current.docs.slice(current.at)].slice(0, MAX_CUTS + 1),
    edits: [back, ...current.edits.slice(current.at)].slice(0, MAX_CUTS),
    at: 0,
    others: null,
    head: tr.doc,
  };
}

/** The document `tr` (an undo or redo) brought back, nearest the current one, and its anchors put back on the comments. */
function recall(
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
const forget = (journal: Journal, id: string): Journal => ({
  ...journal,
  docs: journal.docs.map((d) => (d.anchors.has(id) ? { ...d, anchors: new Map([...d.anchors].filter(([other]) => other !== id)) } : d)),
});

/**
 * Content a step deleted from under an end of a comment: `slice`, deleted at `at` (mapped on as the
 * document changes, before anything inserted there), with the end `offset` into it. An undo that
 * puts the same content back at `at` puts the end back too. Cuts made where this content was,
 * deleted with it, are `inner`, their `at` counted from its start; content deleted only over
 * earlier cuts, not under the end, is a cut with a null `offset` that carries them.
 */
interface Cut {
  at: number;
  slice: Slice;
  offset: number | null;
  inner: readonly Cut[];
}

/** The cuts at each end of a comment, the latest last. */
interface Cuts {
  from: readonly Cut[];
  to: readonly Cut[];
}

/** At most this many cuts are kept for each end, as prosemirror-history keeps 100 events. */
const MAX_CUTS = 100;

/** An anchor moved through a mapping as the plugin moves the ones it keeps: its text gone, it collapses where it was. */
const mapAnchor = (anchor: CommentAnchor, mapping: Mappable): CommentAnchor => ({
  ...anchor,
  from: mapping.map(anchor.from, 1),
  to: Math.max(mapping.map(anchor.from, 1), mapping.map(anchor.to, -1)),
});
/** Replace every anchor with these. */
const setEffect = defineEffect<readonly CommentAnchor[]>({ map: (anchors, mapping) => anchors.map((a) => mapAnchor(a, mapping)) });
/** Anchor a comment, or move one with the same id. */
const addEffect = defineEffect<CommentAnchor>({ map: mapAnchor });
/** Remove a comment's anchor, by id. */
const removeEffect = defineEffect<string>();
/** Make a comment active, or none (null). */
const activeEffect = defineEffect<string | null>();

const key = new PluginKey<PluginState>("comments");
const empty: CommentsState = { comments: [], active: null };

/** The comments and the active one. */
export function commentsOf(state: EditorState): CommentsState {
  const value = key.getState(state);
  return value ? { comments: value.comments, active: value.active } : empty;
}

/** The comments whose text covers `pos`, its ends included; orphaned ones have no text, so never. */
export const commentsAt = (state: EditorState, pos: number): readonly CommentRange[] =>
  commentsOf(state).comments.filter((c) => !c.orphaned && c.from <= pos && pos <= c.to);

const comment = ({ id, from, to }: CommentAnchor): CommentRange => ({ id, from, to, orphaned: from === to });

/** Throw a `RangeError` for an anchor outside `doc`, or one that ends before it starts. */
function checkAnchor(doc: Node, { from, to }: CommentAnchor) {
  if (from < 0 || to > doc.content.size || from > to)
    throw editorError("comments/range-outside-doc", `Comment range ${from}-${to} is outside the document`, { kind: RangeError });
}

const same = (a: readonly CommentRange[], b: readonly CommentRange[]) =>
  a.length === b.length &&
  a.every((c, i) => {
    const d = b[i];
    return !!d && c.id === d.id && c.from === d.from && c.to === d.to;
  });

/**
 * One inline decoration per stretch of text with the same comments on it, so overlapping comments
 * split into pieces that each list all of theirs.
 */
function decorate(doc: Node, comments: readonly CommentRange[], active: string | null): DecorationSet {
  const live = comments.filter((c) => !c.orphaned);
  if (live.length === 0) return DecorationSet.empty;
  const edges = [...new Set(live.flatMap((c) => [c.from, c.to]))].sort((a, b) => a - b);
  const decorations: Decoration[] = [];
  edges.forEach((from, i) => {
    const to = edges[i + 1];
    if (to === undefined) return;
    const ids = live.filter((c) => c.from <= from && to <= c.to).map((c) => c.id);
    if (ids.length === 0) return;
    const attrs: Record<string, string> = { "data-comment": "", "data-comment-ids": ids.join(" ") };
    if (active && ids.includes(active)) attrs["data-active"] = "";
    decorations.push(Decoration.inline(from, to, attrs));
  });
  return DecorationSet.create(doc, decorations);
}

/**
 * Whether `tr` put text at an edge between two stretches inside a comment: text there is that
 * comment's, but a mapped decoration on either side leaves it out, so they are drawn again.
 */
function wroteAtInnerEdge(tr: Transaction, comments: readonly CommentRange[]): boolean {
  const live = comments.filter((c) => !c.orphaned);
  const mapping = changedMapping(tr);
  return live.some((c) =>
    [c.from, c.to].some((edge) => mapping.map(edge, -1) !== mapping.map(edge, 1) && live.some((other) => other.from < edge && edge < other.to)),
  );
}

/** An end of a comment and the cuts made at it. */
interface End {
  pos: number;
  cuts: readonly Cut[];
}

/**
 * An end of a comment (`side` -1 for its start, 1 for its end) mapped through one step, from
 * `before` to `after`.
 *
 * Content the step deletes on the comment's side of the end is a cut. In undo and redo
 * (`history`), a step that puts a cut's content back where it was, the same content at the same
 * place, puts the end back where it was in it, and the cuts inside it come back out; prosemirror-
 * history merges the steps of one event, so a step can put back several cuts at once, typing
 * replaced. Anything else maps the end as any edit does.
 */
function mapEnd(map: StepMap, [before, after]: [Node, Node], end: End, side: -1 | 1, history: boolean): End & { back: boolean } {
  let pos: number | null = null;
  // Cuts still in `before`'s positions, and those put back, in `after`'s.
  const waiting = [...end.cuts];
  const out: Cut[] = [];
  if (history) {
    map.forEach((oldStart, oldEnd, newStart, newEnd) => {
      const fits = (cut: Cut, x: number) => x + cut.slice.size <= newEnd && after.slice(x, x + cut.slice.size).eq(cut.slice);
      const putBack = (cut: Cut, x: number) => {
        if (cut.offset !== null) pos = x + cut.offset;
        for (const inner of [...cut.inner].reverse()) {
          if (fits(inner, x + inner.at)) putBack(inner, x + inner.at);
          else out.unshift({ ...inner, at: x + inner.at });
        }
      };
      for (let i = waiting.length - 1; i >= 0; i--) {
        const cut = waiting[i];
        if (!cut || cut.at < oldStart || cut.at > oldEnd || !fits(cut, newStart + cut.at - oldStart)) continue;
        waiting.splice(i, 1);
        putBack(cut, newStart + cut.at - oldStart);
      }
    });
  }
  const made: Cut[] = [];
  map.forEach((oldStart, oldEnd, newStart) => {
    if (oldEnd === oldStart) return;
    // Content deleted on the comment's side of the end, which an undo must put back inside it.
    const under = pos === null && oldStart <= end.pos && end.pos <= oldEnd && (side < 0 ? end.pos < oldEnd : end.pos > oldStart);
    // Earlier cuts where the content was go with it; one at its start stays before it.
    const inner: Cut[] = [];
    for (let i = waiting.length - 1; i >= 0; i--) {
      const each = waiting[i];
      if (!each || each.at <= oldStart || each.at > oldEnd) continue;
      waiting.splice(i, 1);
      inner.unshift({ ...each, at: each.at - oldStart });
    }
    if (under || inner.length) made.push({ at: newStart, slice: before.slice(oldStart, oldEnd), offset: under ? end.pos - oldStart : null, inner });
  });
  const cuts = [...waiting.map((each) => ({ ...each, at: map.map(each.at, -1) })), ...out, ...made].slice(-MAX_CUTS);
  return { pos: pos ?? map.map(end.pos, -side), cuts, back: pos !== null };
}

/**
 * Map each anchor through a change (`changedMapping`, so a binding that replaces the whole document,
 * as y-prosemirror does, moves it as an edit would), a step at a time: text typed at either edge
 * stays outside it. A comment whose text is deleted is orphaned at the point where the text was.
 * An undo or redo that puts back text deleted from under an end puts the end back (`mapEnd`), so a
 * comment comes back whole, orphaned or only cut short.
 */
function mapComments(tr: Transaction, history: boolean, comments: readonly CommentRange[], cuts: ReadonlyMap<string, Cuts>) {
  const { maps } = changedMapping(tr);
  const nextCuts = new Map(cuts);
  let changed = false;
  let restored = false;
  const next = comments.map((c) => {
    let from: End = { pos: c.from, cuts: cuts.get(c.id)?.from ?? [] };
    let to: End = { pos: c.to, cuts: cuts.get(c.id)?.to ?? [] };
    maps.forEach((map, i) => {
      const docs: [Node, Node] = [tr.docs[i] ?? tr.before, tr.docs[i + 1] ?? tr.doc];
      const start = mapEnd(map, docs, from, -1, history);
      const end = mapEnd(map, docs, to, 1, history);
      if (start.back || end.back) restored = true;
      // Text replaced under the whole comment leaves its start after its end: it collapses.
      [from, to] = [start, { ...end, pos: Math.max(start.pos, end.pos) }];
    });
    if (from.cuts.length || to.cuts.length) nextCuts.set(c.id, { from: from.cuts, to: to.cuts });
    else nextCuts.delete(c.id);
    if (from.pos === c.from && to.pos === c.to) return c;
    changed = true;
    return { id: c.id, from: from.pos, to: to.pos, orphaned: from.pos === to.pos };
  });
  return { comments: changed ? next : comments, cuts: nextCuts, restored };
}

/**
 * The anchors after a binding's change (another peer's, or its own undo) where the binding found
 * their ends (`positionFinders`), rather than where `changedMapping` mapped them: as the change was
 * written, not as a diff reads it.
 */
function foundAgain(tr: Transaction, state: EditorState, before: readonly CommentRange[], mapped: readonly CommentRange[]): readonly CommentRange[] {
  const find = positionFinderOf(tr, state);
  if (!find) return mapped;
  let changed = false;
  const next = mapped.map((c, i) => {
    const was = item(before, i);
    const from = find(was.from, 1);
    const to = find(was.to, -1);
    if (from === null || to === null || (from === c.from && Math.max(from, to) === c.to)) return c;
    changed = true;
    return comment({ id: c.id, from, to: Math.max(from, to) });
  });
  return changed ? next : mapped;
}

/** Each comment's ends, for a binding to find exactly after another peer's change. */
export const keptEnds = (state: EditorState): KeptPosition[] =>
  (key.getState(state)?.comments ?? []).flatMap((c) => [
    { pos: c.from, assoc: 1 as const },
    { pos: c.to, assoc: -1 as const },
  ]);

/** `cuts` less `id`'s. */
const without = (cuts: ReadonlyMap<string, Cuts>, id: string): ReadonlyMap<string, Cuts> =>
  cuts.has(id) ? new Map([...cuts].filter(([other]) => other !== id)) : cuts;

/** Options for `defineComments`. */
export interface CommentsOptions {
  /**
   * Called with every anchor after this peer changes them: its own edit moving or orphaning one,
   * `addComment` or `removeComment`. Never for another peer's edit, which moves the anchors here
   * too but is that peer's to report, and never for `setComments`, which loads what the app has.
   */
  onChange?: ((comments: readonly CommentRange[]) => void) | undefined;
}

/** What `tr`'s effects make of the comments, in order: `sequence(addComment(a), addComment(b))` adds both. `told` says whether any did. */
function applyCommentEffects(tr: Transaction, held: Pick<PluginState, "comments" | "cuts" | "journal" | "active">) {
  let { comments, cuts, journal, active } = held;
  let told = false;
  for (const effect of effectsIn(tr)) {
    if (effect.is(setEffect)) {
      const loaded = effect.value.map(comment);
      // Compared by id: an app storing the anchors on every change can load them back in another order.
      const [was, now] = [anchorsOf(comments), anchorsOf(loaded)];
      const moved = [...new Set([...was.keys(), ...now.keys()])].filter((id) => {
        const [a, b] = [was.get(id), now.get(id)];
        return !a || !b || a.from !== b.from || a.to !== b.to;
      });
      if (!moved.length && same(loaded, comments)) continue;
      comments = loaded;
      // An anchor loaded where it already was keeps its cuts, and undo keeps what it knows of it; a
      // moved, new or removed one has neither.
      cuts = new Map([...cuts].filter(([id]) => !moved.includes(id)));
      for (const id of moved) journal = forget(journal, id);
    } else if (effect.is(addEffect)) {
      const added = comment(effect.value);
      comments = comments.some((c) => c.id === added.id) ? comments.map((c) => (c.id === added.id ? added : c)) : [...comments, added];
      cuts = without(cuts, added.id);
      journal = forget(journal, added.id);
    } else if (effect.is(removeEffect)) {
      const removed = effect.value;
      comments = comments.filter((c) => c.id !== removed);
      cuts = without(cuts, removed);
      journal = forget(journal, removed);
    } else if (effect.is(activeEffect)) {
      active = effect.value;
    } else continue;
    told = true;
  }
  return { comments, cuts, journal, active, told };
}

/**
 * Comment anchors in plugin state, mapped through every transaction. The commented text gets an
 * inline decoration with `data-comment`, its ids in `data-comment-ids`, and `data-active` on the
 * active comment's. Clicking commented text makes its comment active (the shortest, where comments
 * overlap); clicking other text clears it.
 */
export function commentsPlugin(): Plugin<PluginState> {
  return new Plugin<PluginState>({
    key,
    state: {
      init: () => ({ comments: [], active: null, decorations: DecorationSet.empty, cuts: new Map(), journal: emptyJournal }),
      apply(tr, prev, _old, state) {
        const history = isUndoRedo(tr, state);
        const mapped = tr.docChanged ? mapComments(tr, history, prev.comments, prev.cuts) : { comments: prev.comments, cuts: prev.cuts, restored: false };
        let { comments, cuts, restored } = mapped;
        // A binding's change, another peer's or its own undo: it found the ends again where it can.
        if (tr.docChanged) {
          // Found again elsewhere, or orphaned: the mapped highlight is no longer where the anchor is.
          const again = foundAgain(tr, state, prev.comments, comments);
          if (again !== comments) restored = true;
          comments = again;
        }
        let journal = prev.journal;
        const recalled = tr.docChanged && history ? recall(journal, tr, prev.comments, comments) : null;
        if (recalled) {
          journal = recalled.journal;
          if (recalled.comments.some((c, i) => c !== comments[i])) {
            comments = recalled.comments;
            restored = true;
          }
        } else journal = record(journal, tr, state, prev.comments, comments);
        const effects = applyCommentEffects(tr, { comments, cuts, journal, active: prev.active });
        ({ comments, cuts, journal } = effects);
        const { told } = effects;
        const active = effects.active && comments.some((c) => c.id === effects.active) ? effects.active : null;
        if (comments === prev.comments && active === prev.active) {
          return tr.docChanged
            ? { ...prev, cuts, journal, decorations: prev.decorations.map(changedMapping(tr), tr.doc) }
            : journal === prev.journal
              ? prev
              : { ...prev, journal };
        }
        // An edit only moves the decorations with the text, unless it put an orphaned comment back
        // or wrote where one comment's stretch meets another's inside a comment.
        const decorations =
          !told && tr.docChanged && !restored && !wroteAtInnerEdge(tr, prev.comments)
            ? prev.decorations.map(changedMapping(tr), tr.doc)
            : decorate(state.doc, comments, active);
        return { comments, active, decorations, cuts, journal };
      },
    },
    props: {
      decorations: (state) => key.getState(state)?.decorations,
      handleClick(view, pos) {
        const under = commentsAt(view.state, pos);
        const shortest = under.reduce<CommentRange | null>((best, c) => (!best || c.to - c.from < best.to - best.from ? c : best), null);
        const id = shortest?.id ?? null;
        if (id !== commentsOf(view.state).active) setActiveComment(id)(view.state, view.dispatch);
        // The click still places the cursor.
        return false;
      },
    },
  });
}

/**
 * Whether a dispatch changed the anchors here, for this peer to report: `addComment`,
 * `removeComment`, or its own edit moving or orphaning one. Not `setComments`, which loads what the
 * app has, and not another peer's edit, which moves the anchors here as it does there but is theirs
 * to report. A gap, which can't say whose it was, is reported when the anchors changed.
 */
function changedHere({ transactions, startState, state }: TransactionUpdate): boolean {
  if (transactions.some((tr) => effectValues(tr, setEffect).length > 0)) return false;
  if (transactions.some((tr) => effectValues(tr, addEffect).length > 0 || effectValues(tr, removeEffect).length > 0)) return true;
  const [root] = transactions;
  return key.getState(state)?.comments !== key.getState(startState)?.comments && !(root && isRemoteTransaction(root, state));
}

/** `onChange`, told of each dispatch that changed the anchors here. */
export const commentsListener = ({ onChange }: CommentsOptions = {}) =>
  transactionListeners.of((update) => {
    if (onChange && changedHere(update)) onChange(commentsOf(update.state).comments);
  });

const run = <T>(state: EditorState, dispatch: ((tr: Transaction) => void) | undefined, effect: Effect<T>) => {
  if (!key.getState(state)) return false;
  dispatch?.(skipHistory(addEffects(state.tr, effect)));
  return true;
};

/**
 * Anchor a comment to `range`, the selection by default. An id already used moves to the new range.
 * Fails on an empty range; throws a `RangeError` for one outside the document or backwards.
 */
export const addComment =
  (id: string, range?: { from: number; to: number }): Command =>
  (state, dispatch) => {
    const { from, to } = range ?? state.selection;
    checkAnchor(state.doc, { id, from, to });
    if (from === to) return false;
    return run(state, dispatch, addEffect.of({ id, from, to }));
  };

/** Remove a comment's anchor. */
export const removeComment =
  (id: string): Command =>
  (state, dispatch) =>
    commentsOf(state).comments.some((c) => c.id === id) && run(state, dispatch, removeEffect.of(id));

/**
 * Replace every anchor with the app's, as its storage has them now. `onChange` isn't called for
 * these. Anchors equal to the ones held keep them, so loading after every change costs nothing.
 * Throws a `RangeError` for an anchor outside the document.
 */
export const setComments =
  (anchors: readonly CommentAnchor[]): Command =>
  (state, dispatch) => {
    for (const anchor of anchors) checkAnchor(state.doc, anchor);
    return run(state, dispatch, setEffect.of(anchors));
  };

/** Make a comment active (its text gets `data-active`), or none with null. */
export const setActiveComment =
  (id: string | null): Command =>
  (state, dispatch) =>
    (id === null || commentsOf(state).comments.some((c) => c.id === id)) && run(state, dispatch, activeEffect.of(id));
