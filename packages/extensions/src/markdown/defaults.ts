import type { MarkSerializerSpec } from "@editor-components/markdown";
import { defaultMarkdownSerializer } from "prosemirror-markdown";
import type { Mark, Node } from "prosemirror-model";
import { editorError } from "@editor-components/core";

/* prosemirror-markdown's own writers, for the nodes and marks it has them for. */

export function defaultNodeWriter(name: string) {
  const write = defaultMarkdownSerializer.nodes[name];
  if (!write) throw editorError("extensions/no-markdown-writer", `prosemirror-markdown has no writer for the node "${name}"`, { kind: RangeError });
  return write;
}

export function defaultMarkWriter(name: string) {
  const write = defaultMarkdownSerializer.marks[name];
  if (!write) throw editorError("extensions/no-markdown-writer", `prosemirror-markdown has no writer for the mark "${name}"`, { kind: RangeError });
  return write;
}

/** A letter or a digit, before which a closing `_` doesn't close emphasis. */
const WORD = /[\p{L}\p{N}]/u;

/**
 * Whether `mark` opening at `index` of `parent` opens again: the text before it has it too, and the
 * writer closed it there to close a mark inside it (bold inside italic), so its delimiter comes right
 * after that mark's. Asterisks there would make one run (`**ab*cd****ef*`) that reads as text; it is
 * written with underscores instead, unless a letter or digit follows it, which `_` can't close before.
 */
function reopened(mark: Mark, parent: Node, index: number): boolean {
  if (index === 0 || !mark.isInSet(parent.child(index - 1).marks)) return false;
  let end = index;
  while (end < parent.childCount && mark.isInSet(parent.child(end).marks)) end++;
  return !WORD.test(end < parent.childCount ? (parent.child(end).text ?? "").charAt(0) : "");
}

/**
 * prosemirror-markdown's writer for emphasis (`em`, `strong`), with `stars` as it writes it, and
 * `underscores` where it opens again right after another emphasis closes (`reopened`).
 */
export function emphasisWriter(name: string, stars: string, underscores: string): MarkSerializerSpec {
  // A mark never nests in itself: each close is the last open's.
  let delimiter = stars;
  return {
    ...defaultMarkWriter(name),
    open: (_state, mark, parent, index) => (delimiter = reopened(mark, parent, index) ? underscores : stars),
    close: () => delimiter,
  };
}
