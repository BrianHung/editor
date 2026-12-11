import type { Node } from "prosemirror-model";

/**
 * A leaf's text, as `Node.textBetween` takes it: its own `leafText` (a mention's "@Ada", an
 * equation's source), a newline for the schema's line break (`linebreakReplacement`), and nothing
 * for any other leaf (an image, a divider). `getText` reads a document with it.
 */
export const leafText = (leaf: Node): string => leaf.type.spec.leafText?.(leaf) ?? (leaf.type.spec.linebreakReplacement ? "\n" : "");
