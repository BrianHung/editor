import { isInCode } from "@editor-components/core/internal";
import { InputRule } from "prosemirror-inputrules";
import type { Attrs, MarkType, NodeType } from "prosemirror-model";
import type { EditorState, Transaction } from "prosemirror-state";
import { marksAllow } from "./schema";
import { sharedAttrs } from "./schema";

/**
 * `# ` and the like: the line becomes that kind of block, as prosemirror-inputrules'
 * textblockTypeInputRule does, but it stays the same block: attributes both types have (a block id,
 * say) are kept, so changing its type never makes a new block.
 */
export function textblockRule(pattern: RegExp, type: NodeType, attrsOf: (match: RegExpMatchArray) => Attrs = () => ({})): InputRule {
  return new InputRule(pattern, (state, match, start, end) => {
    const $start = state.doc.resolve(start);
    if (isInCode($start)) return null;
    if (!$start.node(-1).canReplaceWith($start.index(-1), $start.indexAfter(-1), type)) return null;
    return state.tr.delete(start, end).setBlockType(start, start, type, { ...sharedAttrs($start.parent, type), ...attrsOf(match) });
  });
}

/**
 * The typed text put in, and where the whole match now is. A rule fires before the text is in the
 * document, and the text can be more than the one character a key types (an autocorrected word, an
 * IME commit): counting from the match's start, never from `end`, keeps a rule's positions right.
 */
export function withTyped(state: EditorState, match: RegExpMatchArray, start: number, end: number, typed: string): { tr: Transaction; to: number } {
  const to = start + match[0].length;
  return { tr: state.tr.insertText(typed, to - typed.length, end), to };
}

/**
 * `**bold**` and the like: the markers go, the text between them gains the mark (keeping its line
 * breaks, inline nodes and other marks), and what you type next is plain.
 */
export function markRule(pattern: RegExp, type: MarkType): InputRule {
  return new InputRule(
    pattern,
    (state, match, start, end, typed) => {
      const $start = state.doc.resolve(start);
      if (isInCode($start)) return null;
      if (!marksAllow($start.marks(), type)) return null;
      const text = match[1];
      if (text === undefined) return null;
      // The markers are the same length on each side.
      const marker = (match[0].length - text.length) / 2;
      const { tr, to } = withTyped(state, match, start, end, typed);
      tr.delete(to - marker, to).delete(start, start + marker);
      return tr.addMark(start, to - 2 * marker, type.create()).removeStoredMark(type);
    },
    // Inside inline code the markers are just text.
    { inCodeMark: false },
  );
}

const escapeRegExp = (text: string) => text.replace(/[\\^$.*+?()[\]{}|-]/g, "\\$&");

/**
 * The rule for text between two `marker`s as you type: `**bold**`, `_italic_`, `~strike~`. A
 * one-character marker isn't one after a word or another of itself, so `snake_case` and the inner
 * `*` of `**` stay text.
 */
export function delimiterRule(marker: string, type: MarkType): InputRule {
  const m = escapeRegExp(marker);
  const c = escapeRegExp(marker[0] ?? "");
  const before = marker.length === 1 ? `(?<![${c}\\w])` : "";
  return markRule(new RegExp(`${before}${m}([^${c}\\s](?:[^${c}]*[^${c}\\s])?)${m}$`), type);
}

/** Each marker's rule, the longest first, so `**` is tried before `*`. */
export const delimiterRules = (markers: readonly string[], type: MarkType): InputRule[] =>
  [...markers].sort((a, b) => b.length - a.length).map((marker) => delimiterRule(marker, type));
