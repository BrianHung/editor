import { Fragment, type Node, type ResolvedPos, type Schema, Slice } from "prosemirror-model";
import type { EditorView } from "prosemirror-view";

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

/**
 * Paste `slice` as one line of its text, for a one-line textblock such as a caption (in its
 * `handlePaste`): blocks pasted in it would carry its tail out as paragraphs. False when the slice
 * is inline already, which pastes as it is.
 */
export function pasteOneLine(view: EditorView, slice: Slice): boolean {
  if (!slice.content.firstChild?.isBlock) return false;
  const line = slice.content
    // A hard break is a line too, so its words stay apart.
    .textBetween(0, slice.content.size, "\n", (leaf) => leaf.type.spec.leafText?.(leaf) ?? "\n")
    .trim()
    .replace(/\s*\n\s*/g, " ");
  const tr = line ? view.state.tr.insertText(line) : view.state.tr.deleteSelection();
  view.dispatch(tr.setMeta("paste", true).setMeta("uiEvent", "paste").scrollIntoView());
  return true;
}
