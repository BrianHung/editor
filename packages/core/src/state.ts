import { DOMParser, DOMSerializer, type Fragment, type Node, type Schema } from "prosemirror-model";
import { type Command, EditorState, Selection, type Transaction } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { AddMarkStep, AddNodeMarkStep, AttrStep, Mapping, RemoveMarkStep, RemoveNodeMarkStep, ReplaceStep, StepMap } from "prosemirror-transform";
import { defineEffect, effectOf, effectsIn, mapEffects, setEffects } from "./effect";
import type { Extension } from "./extension";
import { defineFacet, facets, facetValue } from "./facet";
import { htmlDocument } from "./html";
import { logTransactions } from "./listen";
import { resolve } from "./resolve";

/*
 * Thin helpers over ProseMirror's EditorState and EditorView: there is no editor object of ours.
 * Make a state from extensions, then use it as ProseMirror does.
 */

/** Content: a ProseMirror node, its JSON, or HTML. */
export type Content = Node | Record<string, unknown> | string;

const isNode = (content: Content): content is Node => typeof content === "object" && "nodeSize" in content && typeof content.nodeSize === "number";

function dom(what: string): Document {
  if (typeof document === "undefined") throw new Error(`${what} needs a DOM. On the server, pass the document as JSON instead.`);
  return document;
}

/**
 * A document in `schema` from a node, its JSON, or HTML (parsed by the schema's `parseDOM` rules,
 * so it needs a DOM). A node from another schema is carried over through its JSON.
 */
export function parseContent(schema: Schema, content: Content): Node {
  if (typeof content === "string") {
    const el = dom("Parsing HTML").createElement("div");
    el.innerHTML = content;
    return DOMParser.fromSchema(schema).parse(el);
  }
  if (isNode(content)) return content.type.schema === schema ? content : schema.nodeFromJSON(content.toJSON());
  return schema.nodeFromJSON(content);
}

/** Options for `createState`. */
export interface CreateStateOptions {
  /**
   * A schema to use rather than one made from the extension's nodes and marks, which must all be
   * in it: one a CRDT binding's document is in, so its node types are the editor's own.
   */
  schema?: Schema;
  /** What it holds. An empty document by default. A node in `schema` is used as it is. */
  content?: Content;
  /** Where the cursor starts. */
  selection?: "start" | "end";
}

/**
 * An `EditorState` with the schema and plugins the extension makes:
 * `new EditorView(place, { state: createState(extension, { content: "<p>Hi</p>" }) })`.
 */
export function createState(extension: Extension, { schema: given, content, selection }: CreateStateOptions = {}): EditorState {
  const { schema, plugins } = resolve(extension, given);
  const doc = content === undefined ? emptyDoc(schema) : parseContent(schema, content);
  const at = selection === "end" ? Selection.atEnd(doc) : selection === "start" ? Selection.atStart(doc) : undefined;
  return EditorState.create({ schema, plugins, doc, selection: at });
}

function emptyDoc(schema: Schema): Node {
  const doc = schema.topNodeType.createAndFill();
  if (!doc) throw new RangeError(`"${schema.topNodeType.name}" can't be made empty: its content needs a node that can't be made by itself.`);
  return doc;
}

/**
 * The transaction a view should apply for `tr`: `tr` through every `facets.dispatchFilters` input,
 * highest priority first, or `null` when one drops it. Core's `dispatchTransaction` and `Editor.Root`
 * call it; so does a view whose state you keep yourself, before it applies the transaction.
 */
export function filterDispatch(state: EditorState, tr: Transaction): Transaction | null {
  let next: Transaction | null = tr;
  for (const filter of facetValue(state, facets.dispatchFilters)) {
    next = filter(next, state);
    if (!next) return null;
  }
  return next;
}

/**
 * A plain view's `dispatchTransaction`, as `Editor.Root` dispatches: `tr` through the dispatch filters
 * (`filterDispatch`), applied, and recorded for `transactionListeners` (`logTransactions`), then shown.
 *
 * ```ts
 * new EditorView(place, { state: createState(extension), dispatchTransaction });
 * ```
 */
export function dispatchTransaction(this: EditorView, tr: Transaction): void {
  const state = this.state;
  const filtered = filterDispatch(state, tr);
  if (!filtered) return;
  const applied = state.applyTransaction(filtered);
  logTransactions(this, state, applied);
  this.updateState(applied.state);
}

/**
 * The meta ProseMirror's own modules set and read by name, which a transaction made in place of
 * another keeps: whether undo records it (`addToHistory`), the composition it is part of
 * (`composition`), and what made it (`pointer`, `paste`, `uiEvent`). Every other key is a plugin's
 * own, made for the state the transaction was made from.
 */
const CARRIED_META = ["addToHistory", "composition", "pointer", "paste", "uiEvent"];

function carryMeta(from: Transaction, to: Transaction) {
  for (const key of CARRIED_META) {
    const value = from.getMeta(key);
    if (value !== undefined) to.setMeta(key, value);
  }
}

/**
 * Add what `next` does to `tr`, whose document `next` was made from (an equal one): its steps, the
 * selection and stored marks it set, its scroll, and its effects after `tr`'s, which move through its
 * steps. So several commands, each run on the state the one before it left, go out as one
 * transaction. Of its meta it carries ProseMirror's own, and that of the plugins of `state` (any
 * state of the editor), whose keys are known. Internal: `sequence` and `turnInto`.
 */
export function extendWith(tr: Transaction, next: Transaction, state: EditorState): Transaction {
  for (const step of next.steps) tr.step(step);
  if (next.selectionSet) tr.setSelection(next.selection.map(tr.doc, StepMap.empty));
  if (next.storedMarksSet) tr.setStoredMarks(next.storedMarks);
  if (next.scrolledIntoView) tr.scrollIntoView();
  carryMeta(next, tr);
  for (const plugin of state.plugins) {
    const value = next.getMeta(plugin);
    if (value !== undefined) tr.setMeta(plugin, value);
  }
  return setEffects(tr, [...mapEffects(effectsIn(tr), next.mapping), ...effectsIn(next)]);
}

/**
 * `tr`, made from a document the editor has moved past, as a transaction on `state`: what a view whose
 * state is kept elsewhere (`Editor.Root`'s, in React) does with a transaction dispatched from the
 * state it last drew. `applied` holds the transactions applied since that document, oldest first,
 * ending at `state`.
 *
 * Its steps are mapped over `applied` as prosemirror-collab's `rebaseSteps` maps a peer's unconfirmed
 * steps over the ones confirmed before them, and a step whose place is gone (its text deleted
 * meanwhile) is left out. The selection and effects it carries move with them (`defineEffect`'s
 * `map`), and its stored marks, scroll, time and ProseMirror's own meta go with it.
 *
 * Null when it can't be: when `applied` doesn't reach back to its document, or when it carries a
 * plugin's own meta. That meta is the plugin's state for the older document (prosemirror-history's
 * undo carries the whole history it leaves), and a rebased copy would put it back over what was
 * applied since.
 */
export function rebaseTransaction(tr: Transaction, applied: readonly Transaction[], state: EditorState): Transaction | null {
  const start = applied.findIndex((t) => t.before === tr.before);
  if (start < 0 || state.plugins.some((plugin) => tr.getMeta(plugin) !== undefined)) return null;
  const { steps } = tr;
  // From `tr`'s document back to the one it was made from, then on to `state`'s.
  const mapping = new Mapping();
  for (const step of [...steps].reverse()) mapping.appendMap(step.getMap().invert());
  for (const t of applied.slice(start)) mapping.appendMapping(changedMapping(t));
  const next = state.tr;
  steps.forEach((step, i) => {
    // The step's own inverse is at `inverse`; what follows it is the way to `next.doc`.
    const inverse = steps.length - 1 - i;
    const mapped = step.map(mapping.slice(inverse + 1));
    // A step that applies mirrors its inverse, so the steps after it map through the pair as through nothing.
    if (mapped && !next.maybeStep(mapped).failed) mapping.appendMap(mapped.getMap(), inverse);
  });
  if (tr.selectionSet) next.setSelection(tr.selection.map(next.doc, mapping));
  if (tr.storedMarksSet) next.setStoredMarks(tr.storedMarks);
  if (tr.scrolledIntoView) next.scrollIntoView();
  next.setTime(tr.time);
  carryMeta(tr, next);
  return setEffects(next, mapEffects(effectsIn(tr), mapping));
}

/**
 * Commands as one: each runs on the state the ones before it left, what they dispatch goes out as
 * one transaction, so undo takes them back together, and if one doesn't apply, none do.
 * `sequence(toggleBold, setLink(url))(view.state, view.dispatch)`.
 *
 * Each command is given a real state, made with `state.apply` from what the ones before it
 * dispatched, and dispatches as it would alone. Asked without `dispatch` (can it run?), each
 * command is asked, without one, of the state as it is, as prosemirror-commands' `chainCommands`
 * passes `dispatch` through: whether each applies now, nothing run. A command that applies only
 * after the one before it has run says no then; write that pair against one transaction instead.
 */
export function sequence(...commands: Command[]): Command {
  return (state, dispatch, view) => {
    if (!dispatch) return commands.every((command) => command(state, undefined, view));
    const tr = state.tr;
    let current = state;
    for (const command of commands) {
      const made: Transaction[] = [];
      if (!command(current, (t) => made.push(t), view)) return false;
      for (const t of made) {
        // What plugins append to it (a normalizer) is in the state the next command is given, so in the transaction too.
        const applied = current.applyTransaction(t);
        for (const each of applied.transactions) extendWith(tr, each, state);
        current = applied.state;
      }
    }
    dispatch(tr);
    return true;
  };
}

/** Replace the whole document, in one undoable step. */
export function setContent(content: Content): Command {
  return (state, dispatch) => {
    const doc = parseContent(state.schema, content);
    dispatch?.(state.tr.replaceWith(0, state.doc.content.size, doc.content));
    return true;
  };
}

/** Options for `getHTML`. */
export interface GetHTMLOptions {
  /** Writes the nodes and marks instead of the schema's own: one that inlines colors, say. */
  serializer?: DOMSerializer;
}

/**
 * A document as HTML, from its schema's `toDOM`. It works without a DOM too, so a server can render a
 * page read-only: `<div data-slot="editor-content" dangerouslySetInnerHTML={{ __html: getHTML(doc) }} />`.
 */
export function getHTML(doc: Node, { serializer = DOMSerializer.fromSchema(doc.type.schema) }: GetHTMLOptions = {}): string {
  if (typeof document === "undefined") {
    // A `toDOM` that makes real elements (rather than returning a spec) can't run here.
    const fragment = serializer.serializeFragment(doc.content, { document: htmlDocument });
    return String(fragment);
  }
  const el = document.createElement("div");
  el.append(serializer.serializeFragment(doc.content));
  return el.innerHTML;
}

/** A document's text, blocks separated by `separator` (a blank line), line breaks as newlines. */
export function getText(doc: Node, separator = "\n\n"): string {
  // A leaf with its own `leafText` (a mention, an equation) reads as that, a line break
  // (`linebreakReplacement`) as a newline, and any other (an image, a divider) as nothing.
  return doc.textBetween(0, doc.content.size, separator, (leaf) => leaf.type.spec.leafText?.(leaf) ?? (leaf.type.spec.linebreakReplacement ? "\n" : ""));
}

/**
 * Where two documents differ, as a step map from `before` to `after` with one range for each place
 * they differ: empty when they are equal. A binding that rebuilds the document from its own (y-prosemirror)
 * keeps each node it didn't change, the same object, so the children the two share are matched by
 * identity, and only the runs between them are looked into: a run of one node on each side with the
 * same markup by its content, any other by `findDiffStart` and `findDiffEnd` from either end. So two
 * changes far apart are two ranges, and what lies between them stays where it is.
 */
function diffMap(before: Node, after: Node): StepMap {
  const ranges: number[] = [];
  diffContent(before.content, after.content, 0, ranges);
  return ranges.length ? new StepMap(ranges) : StepMap.empty;
}

/** Add the ranges where `a` and `b` differ, `a` starting at `pos` in the old document. */
function diffContent(a: Fragment, b: Fragment, pos: number, ranges: number[]) {
  // The children the two share by identity, in order. Most changes touch one place, so first the
  // children both start and end with, then a lookup for those between.
  let first = 0;
  let offset = 0;
  while (first < a.childCount && first < b.childCount && a.child(first) === b.child(first)) offset += a.child(first++).nodeSize;
  let endA = a.childCount;
  let endB = b.childCount;
  while (endA > first && endB > first && a.child(endA - 1) === b.child(endB - 1)) endA--, endB--;
  const inB = new Map<Node, number>();
  for (let j = first; j < endB; j++) inB.set(b.child(j), j);
  // A run is `a`'s children from `runA` and `b`'s from `j` (at `runB`) up to the next pair they share.
  let runA = offset;
  let runB = offset;
  let i = first;
  let j = first;
  for (let k = first, atA = offset; k <= endA; k++) {
    const match = k < endA ? inB.get(a.child(k)) : endB;
    const size = k < endA ? a.child(k).nodeSize : 0;
    if (match === undefined || match < j) {
      atA += size;
      continue;
    }
    let atB = runB;
    for (let m = j; m < match; m++) atB += b.child(m).nodeSize;
    if (k > i || match > j) diffRun(a.cut(runA, atA), b.cut(runB, atB), pos + runA, ranges);
    atA += size;
    runA = atA;
    runB = atB + size;
    i = k + 1;
    j = match + 1;
  }
}

/** Add the ranges where two runs of children with nothing shared differ, `a` starting at `pos`. */
function diffRun(a: Fragment, b: Fragment, pos: number, ranges: number[]) {
  const nodeA = a.childCount === 1 ? a.firstChild : null;
  const nodeB = b.childCount === 1 ? b.firstChild : null;
  if (nodeA && nodeB && !nodeA.isText && !nodeA.isLeaf && nodeA.sameMarkup(nodeB)) return diffContent(nodeA.content, nodeB.content, pos + 1, ranges);
  const start = a.findDiffStart(b);
  const end = a.findDiffEnd(b);
  if (start == null || !end) return;
  // Where the change repeats what is beside it ("aa" to "aaa"), the two ends overlap the start:
  // move both on by as much, which keeps what the change adds or removes.
  const overlap = Math.max(0, start - Math.min(end.a, end.b));
  ranges.push(pos + start, end.a + overlap - start, end.b + overlap - start);
}

const narrowed = new WeakMap<Transaction, { steps: number; mapping: Mapping }>();

/**
 * `tr.mapping`, with each step that replaces the whole document narrowed to where the document
 * changed. A binding that rewrites the document rather than stepping through it (y-prosemirror, on
 * each change another peer makes) replaces it whole, so its own map says everything changed and
 * maps every position to an end of the document. This one moves a position before the change not
 * at all and one after it by what the change added or removed, as a step of that change would:
 * what a plugin maps its decorations or positions through to keep them across such a change. Changes
 * far apart in one replace (a binding that batches keystrokes, or syncs what a peer wrote offline)
 * are each a range of their own, so what lies between them stays put.
 */
export function changedMapping(tr: Transaction): Mapping {
  const known = narrowed.get(tr);
  if (known?.steps === tr.steps.length) return known.mapping;
  const mapping = new Mapping(
    tr.steps.map((step, i) => {
      const before = tr.docs[i];
      const whole = before && step instanceof ReplaceStep && step.from === 0 && step.to === before.content.size;
      return whole ? diffMap(before, tr.docs[i + 1] ?? tr.doc) : step.getMap();
    }),
  );
  narrowed.set(tr, { steps: tr.steps.length, mapping });
  return mapping;
}

/**
 * The ranges of the last transaction's document that a group of transactions wrote: what an
 * `appendTransaction` looks at to normalize only what changed. A node whose attributes or marks
 * changed (`setNodeAttribute`, `addNodeMark`, which move nothing) is written whole, and so is the
 * text a mark was added to or taken from. A step that replaces the whole
 * document writes only where it differs (`changedMapping`). With `include`, only the transactions
 * it passes count as writing; the rest still move the ranges.
 */
export function changedRanges(transactions: readonly Transaction[], include?: (tr: Transaction) => boolean): { from: number; to: number }[] {
  let ranges: { from: number; to: number }[] = [];
  for (const tr of transactions) {
    const writes = !include || include(tr);
    changedMapping(tr).maps.forEach((map, i) => {
      const step = tr.steps[i];
      ranges = ranges.map(({ from, to }) => ({ from: map.map(from, -1), to: map.map(to, 1) }));
      if (!writes) return;
      if (step instanceof AttrStep || step instanceof AddNodeMarkStep || step instanceof RemoveNodeMarkStep) {
        const node = (tr.docs[i + 1] ?? tr.doc).nodeAt(step.pos);
        if (node) ranges.push({ from: step.pos, to: step.pos + node.nodeSize });
      } else if (step instanceof AddMarkStep || step instanceof RemoveMarkStep) ranges.push({ from: step.from, to: step.to });
      else
        map.forEach((_oldFrom, _oldTo, from, to) => {
          ranges.push({ from, to });
        });
    });
  }
  return ranges;
}

/**
 * Marks a transaction as another peer's edit, for a binding that dispatches them itself:
 * `view.dispatch(addEffects(tr, remote.of(true)))`.
 */
export const remote = defineEffect<boolean>();

/**
 * Tells a collaboration binding's own transactions apart, for a binding that marks them its own way:
 * `remoteTransactions.of((tr) => tr.getMeta(ySyncPluginKey)?.isChangeOrigin === true)`. The binding's
 * own key, never its name: core depends on no binding.
 */
export const remoteTransactions = defineFacet<(tr: Transaction) => boolean>({ static: true, name: "remoteTransactions" });

/**
 * Whether a transaction brings in another peer's edit rather than one made here: one carrying
 * `remote.of(true)`, or one a `remoteTransactions` input recognises. `state` is any state of the
 * editor, before or after `tr`.
 *
 * A plugin that writes in `appendTransaction` (an id, a normalized attribute) skips these: the peer
 * that made the edit already wrote what it needed, and writing it again here would make every peer
 * write it differently. Don't use `addToHistory: false` for this; local edits kept out of undo carry
 * it too.
 */
export function isRemoteTransaction(tr: Transaction, state: EditorState): boolean {
  if (effectOf(tr, remote) === true) return true;
  for (const recognise of facetValue(state, remoteTransactions)) if (recognise(tr)) return true;
  return false;
}
