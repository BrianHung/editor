// What an IME composes in the suggest mode: let through as typed, recorded once the composition ends.
import { mode, modeOf } from "@editor-components/core";
import { imeCompositionOf, skipHistory } from "@editor-components/core/internal";

import { suggestChangesKey } from "@handlewithcare/prosemirror-suggest-changes";
import { history } from "@editor-components/extensions/history";
import { EditorState, Plugin, PluginKey, Selection, type Transaction } from "prosemirror-state";
import { Mapping, ReplaceStep, type Step } from "prosemirror-transform";
import { type Node, Slice } from "prosemirror-model";
import { asProposal } from "./record";

/** Whether ProseMirror dispatched `tr` for text an IME is composing. */
export const isComposed = (tr: Transaction) => imeCompositionOf(tr) !== null;

/**
 * `tr`, which an IME composed, let through as typed. The composition is an undo step of its own,
 * apart from the edits before it and after it: its record takes back what it composed and maps over
 * whatever a peer did meanwhile, and only within one step does an undo map that back exactly.
 */
export const composedAsTyped = (tr: Transaction, state: EditorState): Transaction =>
  mode.allowDocChange(composingKey.getState(state) ? tr : history.isolate(tr));

/** A step made since a composition began: the document it applies to, and whether the IME made it. */
interface Made {
  step: Step;
  doc: Node;
  composed: boolean;
}

/** A composition the suggest mode let through: the steps since it began. */
interface Composing {
  steps: readonly Made[];
}

const composingKey = new PluginKey<Composing | null>("suggestedComposition");

/**
 * The composed text, as a suggestion. Only the composed steps are taken back, last first and each
 * mapped past what came after it, as prosemirror-history undoes an event; what it didn't compose (a
 * peer's edit, a block id appended) stays where it is, so a binding that sends steps never sends it
 * again. The composed steps then go in again on that document, recorded as a suggestion against it.
 * A composed step whose text a peer deleted meanwhile has nothing to take back and stays deleted. Null
 * when one taken back can't go in again, which leaves the text as typed rather than lose it.
 */
function recordComposition(state: EditorState, { steps }: Composing): Transaction | null {
  const n = steps.length;
  // From each step's document to the one now, then through what is taken back and what goes in again.
  const mapping = new Mapping(steps.map(({ step }) => step.getMap()));
  const tr = state.tr;
  const inverses = new Map<number, number>();
  for (const [i, { step, doc, composed }] of [...steps.entries()].reverse()) {
    if (!composed) continue;
    const inverse = step.invert(doc).map(mapping.slice(i + 1));
    // Nothing of it is left to take back where a peer deleted what it composed: that stays deleted.
    const taken = inverse?.apply(tr.doc).doc;
    if (!inverse || !taken || taken.eq(tr.doc)) continue;
    tr.step(inverse);
    mapping.appendMap(inverse.getMap(), i);
    inverses.set(i, mapping.maps.length - 1);
  }
  if (!inverses.size) return null;
  const base = EditorState.create({ doc: tr.doc, selection: state.selection.map(tr.doc, mapping.slice(n)), plugins: state.plugins });
  const edit = base.tr;
  const final = steps.reduce((found, { composed }, i) => (composed ? i : found), -1);
  for (const [i, { step }] of steps.entries()) {
    const at = inverses.get(i);
    if (at === undefined) continue;
    // What the IME left in, where a peer has since deleted it, stays deleted: only what it replaced is.
    const again =
      i === final && step instanceof ReplaceStep && deletedSince(step, mapping.slice(i + 1, n)) ? new ReplaceStep(step.from, step.to, Slice.empty) : step;
    // From the document before it, through itself and its inverse (mirrors, so a range it replaced is recovered whole).
    const mapped = again.map(mapping.slice(i));
    if (!mapped || edit.maybeStep(mapped).failed) return null;
    mapping.appendMap(mapped.getMap(), at);
  }
  edit.setSelection(state.selection.map(edit.doc, mapping.slice(n)));
  const proposal = asProposal(edit, base);
  for (const step of proposal.steps) tr.step(step);
  tr.setSelection(Selection.fromJSON(tr.doc, proposal.selection.toJSON())).setMeta(composingKey, null);
  // In the composition's undo step: prosemirror-history joins it there, as it starts where the
  // composition ended, through a peer's edit since. Refused, the record takes back what was
  // composed, and undo has nothing of either to take back.
  if (proposal.docChanged) history.ungrouped(tr);
  else skipHistory(tr);
  return mode.allowDocChange(tr.setMeta(suggestChangesKey, { skip: true }));
}

/**
 * The steps since the composition began, after `tr`. A rebase by prosemirror-collab (its `rebased`
 * meta counts this peer's unconfirmed steps) starts by taking those back, last first, and ends by
 * making each again, mirroring the step that took it back; so the steps it took back go, and the
 * rest of it follows on, each step made again composed when the one it makes again was.
 */
function following(steps: readonly Made[], tr: Transaction): Made[] {
  const rebased = Number(tr.getMeta("rebased") ?? 0);
  const undone = Math.min(rebased, steps.length);
  const composed = (i: number) => {
    const back = tr.mapping.getMirror(i);
    return isComposed(tr) || (i >= rebased && back !== undefined && back < undone && !!steps[steps.length - 1 - back]?.composed);
  };
  const made = tr.steps.map((step, i) => ({ step, doc: tr.docs[i] ?? tr.doc, composed: composed(i) }));
  return [...steps.slice(0, steps.length - undone), ...made.slice(undone)];
}

/** Whether the content `step` put in is all gone after `since`. */
function deletedSince(step: ReplaceStep, since: Mapping): boolean {
  if (!step.slice.size) return false;
  return since.map(step.from, 1) >= since.map(step.from + step.slice.size, -1);
}

/** Holds what an IME composes in the suggest mode, and records it as a suggestion once the composition ends. */
export const compositionPlugin = () =>
  new Plugin<Composing | null>({
    key: composingKey,
    state: {
      init: () => null,
      apply(tr, value, old) {
        if (tr.getMeta(composingKey) === null) return null;
        if (!value) return isComposed(tr) && tr.docChanged && modeOf(old) === "suggest" ? { steps: following([], tr) } : null;
        if (!tr.docChanged) return value;
        return { steps: following(value.steps, tr) };
      },
    },
    view: (view) => ({
      update() {
        if (view.composing || !composingKey.getState(view.state)) return;
        // Not in the update that ended it: ProseMirror is still drawing that one.
        queueMicrotask(() => {
          const value = composingKey.getState(view.state);
          if (view.isDestroyed || view.composing || !value) return;
          view.dispatch(recordComposition(view.state, value) ?? view.state.tr.setMeta(composingKey, null));
          // The composition's step ends with its record: the next edit starts one.
          view.dispatch(history.isolate(view.state.tr));
        });
      },
    }),
  });
