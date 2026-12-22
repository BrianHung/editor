import type { Attrs, MarkType, Node, NodeType, Schema, Mark, ResolvedPos } from "prosemirror-model";
import { editorError } from "@editor-components/core/internal";

/*
 * A node or mark type by name, for an extension's rules and commands to find a type it defines itself,
 * so a missing one is a mistake to say, not a case to handle.
 */

export function nodeType(schema: Schema, name: string): NodeType {
  const type = schema.nodes[name];
  if (!type)
    throw editorError(
      "extensions/not-in-schema",
      `The node "${name}" isn't in this editor's schema: add the extension that defines it to the editor's own extension.`,
      { kind: RangeError },
    );
  return type;
}

export function markType(schema: Schema, name: string): MarkType {
  const type = schema.marks[name];
  if (!type)
    throw editorError(
      "extensions/not-in-schema",
      `The mark "${name}" isn't in this editor's schema: add the extension that defines it to the editor's own extension.`,
      { kind: RangeError },
    );
  return type;
}

/** The attributes of `node` that `type` has too (a block id, a list's tightness), for a node that changes type but stays the same node. */
export function sharedAttrs(node: Node, type: NodeType): Attrs {
  return Object.fromEntries(Object.entries(node.attrs).filter(([name]) => name in (type.spec.attrs ?? {})));
}

/** Whether text with `marks` can take `type` too: none of them (inline code) excludes it. */
export const marksAllow = (marks: readonly Mark[], type: MarkType) => marks.every((mark) => mark.type === type || !mark.type.excludes(type));

/** Whether some text from `from` to `to` can carry `type`: its block allows it and no mark on it excludes it. */
export function canMark(doc: Node, from: number, to: number, type: MarkType): boolean {
  let can = false;
  doc.nodesBetween(from, to, (node, _pos, parent) => {
    if (can) return false;
    if (node.isInline && parent?.type.allowsMarkType(type)) can = marksAllow(node.marks, type);
    return true;
  });
  return can;
}

/** Whether what is typed at `$cursor` can carry `type`, given the marks it would have. */
export const canMarkAt = ($cursor: ResolvedPos, marks: readonly Mark[], type: MarkType) =>
  $cursor.parent.inlineContent && $cursor.parent.type.allowsMarkType(type) && marksAllow(marks, type);

/**
 * Whether a wrapper's first block is its title, with what follows as its children: a list item
 * (a paragraph, then anything), a flat list's item (in prosemirror-flat-list's `flatList` group) or
 * a toggle heading. A quote or callout takes any block first.
 */
export function hasTitle(wrapper: Node) {
  if (wrapper.type.isInGroup("flatList")) return true;
  const start = wrapper.type.contentMatch;
  const after = wrapper.firstChild && start.matchType(wrapper.firstChild.type);
  if (!after) return false;
  for (let i = 0; i < after.edgeCount; i++) if (!start.matchType(after.edge(i).type)) return true;
  return false;
}

/** The block whose first line `$pos` is in (a list item, a to-do, a toggle): the textblock's parent when it is that parent's first child, else null. */
export const blockOfFirstLine = ($pos: ResolvedPos): Node | null => ($pos.depth >= 2 && $pos.index(-1) === 0 ? $pos.node(-1) : null);
