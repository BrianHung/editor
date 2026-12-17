import type { Attrs, MarkType, Node, NodeType, Schema } from "prosemirror-model";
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
