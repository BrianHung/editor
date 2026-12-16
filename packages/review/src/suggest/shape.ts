import { Fragment, type Node } from "prosemirror-model";
import { type EditorState, NodeSelection, Selection, type Transaction } from "prosemirror-state";
import { AddMarkStep, RemoveMarkStep, ReplaceAroundStep, ReplaceStep, type Step } from "prosemirror-transform";
import { isStruck } from "./marks";

/** Whether `step` gives one block another type in place, as `setBlockType` does. */
const isRetyping = (step: Step) =>
  step instanceof ReplaceAroundStep && step.gapFrom === step.from + 1 && step.gapTo === step.to - 1 && step.slice.size === 2 && step.insert === 1;

/**
 * Whether `tr` leaves a struck block's parent unable to do without it, where it could before, so
 * that accepting would keep an empty block in its place: a list item's paragraph after it turned
 * into a heading, which the item can't start with.
 */
function strandsStruck(tr: Transaction): boolean {
  const { before, doc } = tr;
  const start = before.content.findDiffStart(doc.content);
  const end = before.content.findDiffEnd(doc.content);
  if (start == null || !end) return false;
  const stranded = (node: Node, from: number, to: number) => {
    let found = false;
    node.nodesBetween(from, to, (parent) => {
      if (found || parent.isTextblock || isStruck(parent)) return false;
      const kept: Node[] = [];
      parent.forEach((child) => void (isStruck(child) || kept.push(child)));
      found = kept.length > 0 && kept.length < parent.childCount && !parent.type.validContent(Fragment.from(kept));
      return !found;
    });
    return found;
  };
  return stranded(doc, start, Math.max(start, end.b)) && !stranded(before, start, Math.max(start, end.a));
}

/** The outermost blocks suggested for deletion that `tr` changes, and where they are in `tr.before`. */
export function struckChanged(tr: Transaction): { pos: number; node: Node }[] {
  const { before, doc } = tr;
  const start = before.content.findDiffStart(doc.content);
  const end = before.content.findDiffEnd(doc.content);
  const found: { pos: number; node: Node }[] = [];
  if (start == null || !end) return found;
  before.nodesBetween(start, Math.max(start, end.a), (node, pos) => {
    if (node.isInline) return false;
    if (!isStruck(node)) return true;
    if (!doc.nodeAt(tr.mapping.map(pos, 1))?.eq(node)) found.push({ pos, node });
    return false;
  });
  return found;
}

/**
 * `tr` with a cursor after what it put in place of the selection, where it left that range selected.
 * `insertText` collapses the selection only when the range it replaces closes up, and text with a
 * suggestion in it can't join a code block, so here it often doesn't: the next key would type over
 * the one before.
 */
function typedOver(tr: Transaction, state: EditorState): Transaction {
  const { from, to, empty } = state.selection;
  const [step] = tr.steps;
  if (empty || tr.selection.empty || tr.selectionSet || !(step instanceof ReplaceStep) || step.from !== from || step.to !== to) return tr;
  return tr.setSelection(Selection.near(tr.doc.resolve(tr.mapping.map(to)), -1));
}

/**
 * `tr` with the text it took a deletion mark off taken out. A join into a block that can't mark its
 * text (a code block) clears the marks the block doesn't allow, and struck text would come back as
 * the block's own.
 */
function droppingUnstruck(tr: Transaction): Transaction {
  const cleared = tr.steps.flatMap((step, i) =>
    step instanceof RemoveMarkStep && step.mark.type.name === "deletion" ? [{ from: step.from, to: step.to, after: tr.mapping.slice(i + 1) }] : [],
  );
  const start = tr.steps.length;
  for (const { from, to, after } of cleared) {
    const since = tr.mapping.slice(start);
    const [a, b] = [since.map(after.map(from, 1), 1), since.map(after.map(to, -1), -1)];
    if (a < b) tr.delete(a, b);
  }
  return tr;
}

/**
 * `tr` with its marks kept off struck blocks, where it only adds and removes marks: a mark over a
 * range holding one formats the rest, as a range deleted over one leaves it.
 */
function markingAroundStruck(tr: Transaction, state: EditorState): Transaction {
  const steps = tr.steps.filter((step) => step instanceof AddMarkStep || step instanceof RemoveMarkStep);
  if (steps.length < tr.steps.length) return tr;
  const around = state.tr;
  const apply = (step: AddMarkStep | RemoveMarkStep, from: number, to: number) => {
    if (from < to) around.step(step instanceof AddMarkStep ? new AddMarkStep(from, to, step.mark) : new RemoveMarkStep(from, to, step.mark));
  };
  for (const step of steps) {
    let from = step.from;
    around.doc.nodesBetween(step.from, step.to, (node, pos) => {
      if (!isStruck(node)) return !node.isInline;
      apply(step, from, pos);
      from = Math.max(from, pos + node.nodeSize);
      return false;
    });
    apply(step, from, step.to);
  }
  // Marks only inside struck blocks are an edit into them, refused as any other.
  if (!around.docChanged || around.doc.eq(tr.doc)) return tr;
  return around.setSelection(tr.selection.map(around.doc, around.mapping));
}

/** The edit as it acts on `state`'s document, whose struck blocks are no longer its own. */
export const shaped = (edit: Transaction, state: EditorState) => markingAroundStruck(droppingUnstruck(typedOver(edit, state)), state);

/** What to dispatch instead of `tr` where it can't be recorded, or null where it can. */
export function refusal(tr: Transaction, state: EditorState): Transaction | null {
  const into = struckChanged(tr).find(({ pos, node }) => tr.mapping.map(pos, 1) < tr.mapping.map(pos + node.nodeSize, -1));
  if (into) return state.tr.setSelection(NodeSelection.create(state.doc, into.pos)).scrollIntoView();
  if (tr.steps.every(isRetyping) && strandsStruck(tr)) return state.tr;
  return null;
}
