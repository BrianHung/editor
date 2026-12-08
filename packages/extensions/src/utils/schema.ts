import type { MarkType, NodeType, Schema } from "prosemirror-model";

/*
 * A node or mark type by name, for an extension's rules and commands to find a type it defines itself,
 * so a missing one is a mistake to say, not a case to handle.
 */

export function nodeType(schema: Schema, name: string): NodeType {
  const type = schema.nodes[name];
  if (!type) throw new RangeError(`Unknown node type: ${name}`);
  return type;
}

export function markType(schema: Schema, name: string): MarkType {
  const type = schema.marks[name];
  if (!type) throw new RangeError(`Unknown mark type: ${name}`);
  return type;
}
