import { DOMParser, DOMSerializer, type Node, type Schema } from "prosemirror-model";
import { type Command, EditorState, Selection, type Transaction } from "prosemirror-state";
import { AddMarkStep, AddNodeMarkStep, AttrStep, Mapping, RemoveMarkStep, RemoveNodeMarkStep, ReplaceStep, StepMap } from "prosemirror-transform";
import { defineEffect, effectOf, effectsIn, setEffects } from "./effect";
import type { Extension } from "./extension";
import { defineFacet, facets, facetValue } from "./facet";
import { htmlDocument } from "./html";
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
 * The transaction a view should dispatch for `tr`: `tr` through every `facets.dispatchFilters`
 * input, highest priority first, or `null` when one drops it. Call it in a plain view's
 * `dispatchTransaction`; `Editor.Root` does:
 *
 * ```ts
 * dispatchTransaction(tr) {
 *   const next = filterDispatch(view.state, tr);
 *   if (next) view.updateState(view.state.apply(next));
 * }
 * ```
 */
export function filterDispatch(state: EditorState, tr: Transaction): Transaction | null {
  let next: Transaction | null = tr;
  for (const filter of facetValue(state, facets.dispatchFilters)) {
    next = filter(next, state);
    if (!next) return null;
  }
  return next;
}

/** A transaction's meta, by key: prosemirror-state keeps it private, with no way to list it. */
const metaOf = (tr: Transaction): Readonly<Record<string, unknown>> => (tr as unknown as { meta: Record<string, unknown> }).meta;

/**
 * Add what `next` does to `tr`, whose document `next` was made from (an equal one): its steps, the
 * selection and stored marks it set, its scroll, its effects after `tr`'s, and its other meta. So
 * several commands, each run on the state the one before it left, go out as one transaction. Internal:
 * `sequence` and `turnInto`.
 */
export function extendWith(tr: Transaction, next: Transaction): Transaction {
  for (const step of next.steps) tr.step(step);
  if (next.selectionSet) tr.setSelection(next.selection.map(tr.doc, StepMap.empty));
  if (next.storedMarksSet) tr.setStoredMarks(next.storedMarks);
  if (next.scrolledIntoView) tr.scrollIntoView();
  const effects = effectsIn(tr);
  for (const [key, value] of Object.entries(metaOf(next))) if (key !== "appendedTransaction") tr.setMeta(key, value);
  return setEffects(tr, [...effects, ...effectsIn(next)]);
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
        for (const each of applied.transactions) extendWith(tr, each);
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
 * Where two documents differ, as a step map from `before` to `after`: empty when they are equal.
 * `findDiffStart` and `findDiffEnd` walk in from either end and pass a node the two share without
 * looking inside it, so this costs about one comparison per unchanged node above the change.
 */
function diffMap(before: Node, after: Node): StepMap {
  const start = before.content.findDiffStart(after.content);
  const end = before.content.findDiffEnd(after.content);
  if (start == null || !end) return StepMap.empty;
  // Where the change repeats what is beside it ("aa" to "aaa"), the two ends overlap the start:
  // move both on by as much, which keeps what the change adds or removes.
  const overlap = Math.max(0, start - Math.min(end.a, end.b));
  return new StepMap([start, end.a + overlap - start, end.b + overlap - start]);
}

const narrowed = new WeakMap<Transaction, { steps: number; mapping: Mapping }>();

/**
 * `tr.mapping`, with each step that replaces the whole document narrowed to where the document
 * changed. A binding that rewrites the document rather than stepping through it (y-prosemirror, on
 * each change another peer makes) replaces it whole, so its own map says everything changed and
 * maps every position to an end of the document. This one moves a position before the change not
 * at all and one after it by what the change added or removed, as a step of that change would:
 * what a plugin maps its decorations or positions through to keep them across such a change. Two
 * changes far apart in one replace count as one, from the first to the last, as a binding that
 * batches keystrokes sends them.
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
