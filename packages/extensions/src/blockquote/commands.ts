import { Command, Prec, toggleWrap } from "@editor-components/core";
import { insertParagraph, isInCode } from "@editor-components/core/internal";

/** Wrap the selection in a quote, or lift it out of one: ⌘⇧9. Move it with `toggleBlockquote.keys(keys)`. */
export const toggleBlockquote = Command.define({
  name: "toggleBlockquote",
  keys: ["Mod-Shift-9"],
  prec: Prec.default,
  fallback: toggleWrap("blockquote"),
});

/**
 * Enter in a quote's last line: a text block after the quote, taking the text after the cursor, for
 * a quote written as one block (Shift-Enter breaking its lines). At a line's start, and on an empty
 * line, Enter is left its own: a line above, and leaving the quote.
 */
export const leaveQuote: Command = (state, dispatch) => {
  const { $from, $to } = state.selection;
  if ($from.depth < 2 || !$from.sameParent($to) || $from.parentOffset === 0 || isInCode($from)) return false;
  const quote = $from.node(-1);
  if (quote.type.name !== "blockquote" || $from.index(-1) !== quote.childCount - 1) return false;
  const rest = $to.parent.content.cut($to.parentOffset);
  return insertParagraph($from.after(-1), { content: rest })(state, dispatch && ((tr) => dispatch(tr.delete($from.pos, $from.end()))));
};
