import { Fragment, type Node, type ResolvedPos, type Schema, Slice } from "prosemirror-model";
import type { EditorView } from "prosemirror-view";

// Small helpers over nodes and text that the packages share.

/**
 * @internal 12 random hex characters, from `getRandomValues`, which works on plain-http pages too, where
 * `randomUUID` doesn't: an id for a block, a suggestion or an upload.
 */
export const randomId = (): string => Array.from(crypto.getRandomValues(new Uint8Array(6)), (byte) => byte.toString(16).padStart(2, "0")).join("");

/** @internal A leaf's text for `Node.textBetween`: its `leafText`, or a newline for the schema's line break. */
export const leafText = (leaf: Node): string => leaf.type.spec.leafText?.(leaf) ?? (leaf.type.spec.linebreakReplacement ? "\n" : "");

/** @internal Whether `$pos` is in a code textblock (`spec.code`), whose text is plain: no marks, input rules or rich paste. */
export const isInCode = ($pos: ResolvedPos): boolean => !!$pos.parent.type.spec.code;

/**
 * @internal `text` as a slice of paragraphs, a line each, blank lines kept: ProseMirror's plain-text paste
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
 * @internal Paste `slice` as one line of its text, for a one-line textblock such as a caption (in its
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

/**
 * @internal A size in bytes as people read it: `8 B`, `24.5 KB`, `3 MB`. Powers of 1024, one decimal under
 * ten units and none above.
 */
export function formatFileSize(bytes: number | null | undefined): string {
  if (bytes == null || !Number.isFinite(bytes) || bytes < 0) return "";
  const units = ["B", "KB", "MB", "GB", "TB"];
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit++;
  }
  const shown = unit === 0 || value >= 10 ? Math.round(value) : Math.round(value * 10) / 10;
  return `${shown} ${units[unit]}`;
}
