import { closedBefore, delimiterFlanks, type Flank, type MarkSerializerSpec } from "@editor-components/markdown";
import { defaultMarkdownSerializer } from "prosemirror-markdown";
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

/** How a delimited mark is written: its delimiter, the one to use where that would join the run before (`__`), and the HTML element that says the same. */
export interface DelimiterSyntax {
  delimiter: string;
  underscores?: string | undefined;
  element: string;
}

/**
 * A writer for a mark written between delimiters (emphasis, strikethrough), choosing for each run
 * delimiters that read back as that run, or else the HTML element, whose tags need no flanking.
 *
 * A delimiter is used only where CommonMark reads it one way: an opening one after a space, or
 * between punctuation and a word; a closing one before a space, or between a word and punctuation
 * (`delimiterFlanks`). Between a word and punctuation an opening delimiter opens nothing
 * (`5*~~it~~*`), and between two punctuation marks it may close as well, pairing with what it
 * shouldn't. Opening right where a delimiter of the same character closed (`**b**` before `*c*`)
 * would join the two into one run that reads as neither, so it opens with `underscores` there,
 * which the same rule keeps out of a word.
 *
 * Delimiters move whitespace at either end of the run outside them (`expelEnclosingWhitespace`), so
 * it is what they stand against; tags keep it inside.
 */
export function delimiterWriter({ delimiter, underscores, element }: DelimiterSyntax): MarkSerializerSpec {
  // A mark never nests in itself: each close is the last open's.
  let close = delimiter;
  let tagged = false;
  return {
    open: (state, mark, parent, index) => {
      const flanks = delimiterFlanks(state, mark, parent, index);
      const reads = !flanks || (opens(flanks.open) && closes(flanks.close));
      const joins = closedBefore(state).endsWith(delimiter.charAt(0));
      tagged = !reads || (joins && !underscores);
      const [open, closing] = tagged ? [`<${element}>`, `</${element}>`] : joins && underscores ? [underscores, underscores] : [delimiter, delimiter];
      close = closing;
      return open;
    },
    close: () => close,
    mixable: true,
    // Read as each delimiter is written, after its own open or close has chosen it.
    get expelEnclosingWhitespace() {
      return !tagged;
    },
  };
}

/** Whether an opening delimiter between `before` and `after` only opens. */
const opens = ([before, after]: [Flank, Flank]) => before === "space" || (before === "punctuation" && after === "word");

/** Whether a closing delimiter between `before` and `after` only closes. */
const closes = ([before, after]: [Flank, Flank]) => after === "space" || (after === "punctuation" && before === "word");
