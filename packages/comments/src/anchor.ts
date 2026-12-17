import { editorError } from "@editor-components/core/internal";
import type { Node } from "prosemirror-model";
import type { Mappable } from "prosemirror-transform";

/** Where a comment is: a range of the document, by the id the app keeps its thread under. */
export interface CommentAnchor {
  id: string;
  from: number;
  to: number;
}

/** A comment's range as the editor holds it now, mapped through every edit since its anchor was set. */
export interface CommentRange extends CommentAnchor {
  /** Its text was deleted: the range has collapsed to the point where the text was. */
  orphaned: boolean;
}

/** `list[i]`, which the caller knows is there. */
export function item<T>(list: readonly T[], i: number): T {
  const value = list[i];
  if (value === undefined) throw editorError("comments/no-item", `No item at ${i}`, { kind: RangeError });
  return value;
}

export const anchorsOf = (comments: readonly CommentRange[]) => new Map(comments.map((c) => [c.id, c] as const));

/** An anchor moved through a mapping as the plugin moves the ones it keeps: its text gone, it collapses where it was. */
export const mapAnchor = (anchor: CommentAnchor, mapping: Mappable): CommentAnchor => ({
  ...anchor,
  from: mapping.map(anchor.from, 1),
  to: Math.max(mapping.map(anchor.from, 1), mapping.map(anchor.to, -1)),
});

export const comment = ({ id, from, to }: CommentAnchor): CommentRange => ({ id, from, to, orphaned: from === to });

/** Throw a `RangeError` for an anchor outside `doc`, or one that ends before it starts. */
export function checkAnchor(doc: Node, { from, to }: CommentAnchor) {
  if (from < 0 || to > doc.content.size || from > to)
    throw editorError("comments/range-outside-doc", `Comment range ${from}-${to} is outside the document`, { kind: RangeError });
}
