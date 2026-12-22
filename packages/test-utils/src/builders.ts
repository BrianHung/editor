import { type Command, createState, type Extension } from "@editor-components/core";
import type { Attrs, Node, Schema } from "prosemirror-model";
import { type EditorState, NodeSelection, Selection, TextSelection } from "prosemirror-state";
import { builders } from "prosemirror-test-builder";

/** A node built with its tags: where each `<name>` in its text was, as prosemirror-test-builder makes it. */
export type Tagged = Node & { tag: Record<string, number> };
type Child = string | Node | { flat: readonly Node[]; tag: Record<string, number> };
/** A builder of a node from attributes (optionally) and children. */
export type Builder = (attrsOrFirst?: Attrs | Child, ...children: Child[]) => Tagged;
/** A builder of marked text, a child of a node's builder. */
export type MarkBuilder = (attrsOrFirst?: Attrs | Child, ...children: Child[]) => Child;

/** The short names ProseMirror's own tests use (prosemirror-tables' for tables), for the types an extension has. */
const SHORT = {
  p: { nodeType: "paragraph" },
  h1: { nodeType: "heading", level: 1 },
  h2: { nodeType: "heading", level: 2 },
  h3: { nodeType: "heading", level: 3 },
  ul: { nodeType: "bullet_list" },
  ol: { nodeType: "ordered_list" },
  li: { nodeType: "list_item" },
  pre: { nodeType: "code_block" },
  hr: { nodeType: "horizontal_rule" },
  table: { nodeType: "table" },
  tr: { nodeType: "table_row" },
  td: { nodeType: "table_cell" },
  th: { nodeType: "table_header" },
  br: { nodeType: "hard_break" },
  quote: { nodeType: "blockquote" },
  a: { markType: "link", href: "https://example.com" },
} satisfies Record<string, Attrs>;

/**
 * The builders `tagged` gives: the document, ProseMirror's short names, the common marks (`strong`,
 * `em`, `code`, `a` for a link) and `Names`. A name the schema lacks is undefined at run time.
 */
export type Builders<Names extends string = never> = Record<"doc" | Exclude<keyof typeof SHORT, "a"> | Names, Builder> &
  Record<"a" | "strong" | "em" | "code", MarkBuilder> & { schema: Schema };

/**
 * prosemirror-test-builder's builders for an extension's schema: one per node and mark type, by
 * name, and ProseMirror's short names where the type is there (`p`, `h1`, `li`, `pre`). A string
 * child's `<a>`, `<b>` and other tags are positions, read back from the result's `tag`:
 * `const { doc, p } = tagged(extension); doc(p("one<a>"), p("two"))`.
 */
export function tagged<const Names extends string = never>(extension: Extension): Builders<Names> {
  // The names are the ones destructured (`const { doc, p, callout } = tagged<"callout">(ext)`): an extension's type doesn't hold its nodes.
  const { schema } = createState(extension);
  const names: Record<string, Attrs> = {};
  const short: [string, Attrs][] = Object.entries(SHORT);
  for (const [name, attrs] of short) {
    const type = attrs.nodeType ?? attrs.markType;
    if (schema.nodes[type] || schema.marks[type]) names[name] = attrs;
  }
  // prosemirror-test-builder types every name as either kind; the schema says which each is.
  return builders(schema, names) as unknown as Builders<Names>;
}

/**
 * The selection a tagged document marks, as prosemirror-commands' tests read it: text from `<a>` to
 * `<b>` (or a cursor at `<a>`), the node at `<a>` where `<a>` isn't in text, and the start otherwise.
 */
export function selectionOf(doc: Tagged): Selection {
  const { a, b } = doc.tag;
  if (a === undefined) return Selection.atStart(doc);
  const $a = doc.resolve(a);
  if (!$a.parent.inlineContent) return new NodeSelection($a);
  return new TextSelection($a, b === undefined ? $a : doc.resolve(b));
}

/** The document `build` makes from the extension's own builders: `docOf(extension, ({ doc, p }) => doc(p("one")))`. */
export const docOf = (extension: Extension, build: (nodes: Builders) => Tagged): Tagged => build(tagged(extension));

/**
 * A state of the extension holding `doc`, selected as its tags say: a tagged document, or one built
 * from the extension's own builders (`({ doc, p }) => doc(p("one<a>"))`).
 */
export function stateOf(extension: Extension, content: Tagged | ((nodes: Builders) => Tagged)): EditorState {
  const doc = typeof content === "function" ? docOf(extension, content) : content;
  const state = createState(extension, { schema: doc.type.schema, content: doc });
  // A node in the schema is used as it is, tags and all.
  return state.apply(state.tr.setSelection(selectionOf(doc)));
}

/**
 * Run `command` on `doc`, selected as its tags say, and check what it made, as prosemirror-commands'
 * tests do: the document `result` is, with its selection where it has tags; or, for `null`, that the
 * command fails and changes nothing. Its dry run must give the same answer. Throws on a difference.
 */
export function apply(extension: Extension, doc: Tagged, command: Command, result: Tagged | null): EditorState {
  let state = stateOf(extension, doc);
  const answer = command(state);
  const ran = command(state, (tr) => {
    state = state.apply(tr);
  });
  if (answer !== ran) throw new Error(`The dry run said ${answer}, the run ${ran}`);
  if (ran !== (result !== null)) throw new Error(ran ? `Expected it to fail; it made ${state.doc}` : "Expected it to run; it failed");
  const want = result ?? doc;
  if (!state.doc.eq(want)) throw new Error(`Expected ${want}, got ${state.doc}`);
  if (result && result.tag.a !== undefined && !state.selection.eq(selectionOf(result))) {
    throw new Error(`Expected the selection ${JSON.stringify(selectionOf(result).toJSON())}, got ${JSON.stringify(state.selection.toJSON())}`);
  }
  return state;
}
