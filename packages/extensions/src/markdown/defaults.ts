import { closedBefore, type MarkSerializerSpec } from "@editor-components/markdown";
import { defaultMarkdownSerializer } from "prosemirror-markdown";
import type { Mark, Node } from "prosemirror-model";
import { editorError } from "@editor-components/core/internal";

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

/** A letter or a digit: a `_` between two of them neither opens nor closes emphasis. */
const WORD = /[\p{L}\p{N}]/u;

/** The text of `mark`'s run that starts at `index` of `parent` (an inline node as U+FFFC), and the character after it, "" at the end. */
function runOf(mark: Mark, parent: Node, index: number): { text: string; after: string } {
  let text = "";
  let end = index;
  for (; end < parent.childCount && mark.isInSet(parent.child(end).marks); end++) text += parent.child(end).text ?? "\ufffc";
  return { text, after: end < parent.childCount ? (parent.child(end).text ?? "\ufffc").charAt(0) : "" };
}

/** How emphasis is written: its delimiters as `stars` and as `underscores`, and the HTML element that says the same. */
export interface EmphasisSyntax {
  stars: string;
  underscores: string;
  element: string;
}

/**
 * prosemirror-markdown's writer for emphasis (`em`, `strong`), written so each delimiter run reads
 * back as one. Opening right where a delimiter of the same character closed (`**b**` before `*c*`)
 * would join the two into one run that reads as neither, so it opens with `underscores` there, unless
 * it ends between two letters or digits, where `_` can't close; then it is the HTML element, whose
 * tags join nothing. Whitespace at either end is moved outside the delimiters
 * (`expelEnclosingWhitespace`), so it is what they stand against.
 */
export function emphasisWriter(name: string, { stars, underscores, element }: EmphasisSyntax): MarkSerializerSpec {
  // A mark never nests in itself: each close is the last open's.
  let close = stars;
  return {
    ...defaultMarkWriter(name),
    open: (state, mark, parent, index) => {
      const { text, after } = runOf(mark, parent, index);
      const joins = closedBefore(state).endsWith(stars.charAt(0)) && !/^\s/.test(text);
      const inWord = WORD.test(text.charAt(text.length - 1)) && WORD.test(after);
      const [open, closing] = !joins ? [stars, stars] : !inWord ? [underscores, underscores] : [`<${element}>`, `</${element}>`];
      close = closing;
      return open;
    },
    close: () => close,
  };
}
