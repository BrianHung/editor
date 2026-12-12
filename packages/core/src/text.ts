import type { Node } from "prosemirror-model";

/** A leaf's text for `Node.textBetween`: its `leafText`, or a newline for the schema's line break. */
export const leafText = (leaf: Node): string => leaf.type.spec.leafText?.(leaf) ?? (leaf.type.spec.linebreakReplacement ? "\n" : "");
