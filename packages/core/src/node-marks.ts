import { Fragment, type Mark, type Node, type Schema } from "prosemirror-model";
import { Plugin } from "prosemirror-state";
import { defineNodeAttr, definePlugin } from "./builtins";
import { changedRanges } from "./changes";
import { type Extension, union } from "./extension";
import { defineFacet } from "./facet";
import { isUndoRedo } from "./history";
import { isRemoteTransaction } from "./remote";

// Marks on nodes other than text (a block suggested for deletion, a bold mention) are a part of a
// node that y-prosemirror and loro-prosemirror don't write to their replicas: they keep a node's
// type, attributes and content, and marks only on text. So a binding that keeps attributes is
// given each node's marks as an attribute too.

/**
 * Whether the document's replica keeps marks on blocks (`facets.blockMarks`: a block suggested for
 * deletion). A collaboration binding whose replica can't hold them says false, and what would put
 * one there (a suggestion recorded as its blocks replaced) is refused. True by default.
 */
export const keepsBlockMarks = defineFacet<boolean, boolean>({ combine: (values) => values.every((keeps) => keeps), name: "keepsBlockMarks" });

/** The attribute a node's marks are written to. */
const ATTR = "nodeMarks";

/** A node's marks as the attribute holds them: their JSON, or null for none, which a binding doesn't write. */
const encoded = (marks: readonly Mark[]) => (marks.length ? marks.map((mark) => mark.toJSON()) : null);

/** The marks the attribute of `node` holds; one this schema doesn't know (a newer peer's) is left out. */
function decoded(schema: Schema, node: Node): Mark[] {
  const value: unknown = node.attrs[ATTR];
  if (!Array.isArray(value)) return [];
  return value.flatMap((json) => {
    try {
      return [schema.markFromJSON(json)];
    } catch {
      return [];
    }
  });
}

/** Whether the attribute of `node` says what its marks are. */
const agrees = (node: Node) => JSON.stringify(encoded(node.marks)) === JSON.stringify(node.attrs[ATTR] ?? null);

/**
 * For a collaboration binding whose replica keeps a node's attributes but not its marks
 * (y-prosemirror's, loro-prosemirror's): each node's marks go to an attribute as well, which the
 * binding carries. After this editor's own change, the attribute is written from the marks; after
 * one the binding drew (another peer's, or its undo manager's), the marks are put back from the
 * attribute. Either is appended before the binding writes the change, so a node's marks reach the
 * replica in the same write as the node.
 */
export function nodeMarksAsAttrs(): Extension<never, never> {
  return union(
    defineNodeAttr({ type: (type) => !type.isText && type !== type.schema.topNodeType, attr: ATTR, default: null }),
    definePlugin(
      new Plugin({
        appendTransaction(transactions, _old, state) {
          if (!transactions.some((tr) => tr.docChanged)) return null;
          const drawn = (tr: (typeof transactions)[number]) => isRemoteTransaction(tr, state) || isUndoRedo(tr, state);
          const fromAttrs = changedRanges(transactions, drawn);
          const tr = state.tr;
          for (const { from, to } of changedRanges(transactions))
            state.doc.nodesBetween(from, to, (node, pos, parent) => {
              if (node.isText || agrees(node)) return;
              if (!fromAttrs.some((range) => range.from <= pos && pos < range.to)) {
                tr.setNodeAttribute(pos, ATTR, encoded(node.marks));
                return;
              }
              const marks = decoded(state.schema, node).filter((mark) => parent?.type.allowsMarkType(mark.type) !== false);
              for (const mark of node.marks) if (!mark.isInSet(marks)) tr.removeNodeMark(pos, mark);
              for (const mark of marks) if (!mark.isInSet(node.marks)) tr.addNodeMark(pos, mark);
              // A mark the attribute named that can't be here goes from the attribute too.
              const made = tr.doc.nodeAt(pos);
              if (made && !agrees(made)) tr.setNodeAttribute(pos, ATTR, encoded(marks));
            });
          return tr.docChanged ? tr : null;
        },
      }),
    ),
  );
}

/** `doc` with each node's marks put back from the attribute `nodeMarksAsAttrs` writes: a document read from a replica outside an editor. */
export function withNodeMarks(doc: Node): Node {
  const restore = (node: Node): Node => {
    if (node.isText) return node;
    const children: Node[] = [];
    node.forEach((child) => void children.push(restore(child)));
    const marks = node.attrs[ATTR] === undefined ? node.marks : decoded(node.type.schema, node);
    return node.type.create(node.attrs, Fragment.from(children), marks);
  };
  return restore(doc);
}
