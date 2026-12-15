import { Fragment, type Node, type ResolvedPos, type Schema, Slice } from "prosemirror-model";

/** A leaf's text for `Node.textBetween`: its `leafText`, or a newline for the schema's line break. */
export const leafText = (leaf: Node): string => leaf.type.spec.leafText?.(leaf) ?? (leaf.type.spec.linebreakReplacement ? "\n" : "");

/** Whether `$pos` is in a code textblock (`spec.code`), whose text is plain: no marks, input rules or rich paste. */
export const isInCode = ($pos: ResolvedPos): boolean => !!$pos.parent.type.spec.code;

/**
 * `text` as a slice of paragraphs, a line each, blank lines kept: ProseMirror's plain-text paste
 * merges them. Open at both ends, so its first and last lines join the text around them. Empty in a
 * schema without paragraphs.
 */
export function textSlice(schema: Schema, text: string): Slice {
  const { paragraph } = schema.nodes;
  if (!paragraph) return Slice.empty;
  const lines = text.split(/\r\n?|\n/).map((line) => paragraph.create(null, line ? schema.text(line) : null));
  return new Slice(Fragment.from(lines), 1, 1);
}
