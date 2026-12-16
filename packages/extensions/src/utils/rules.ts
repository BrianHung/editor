import { isInCode } from "@editor-components/core";
import { InputRule } from "prosemirror-inputrules";
import type { Attrs, MarkType, NodeType } from "prosemirror-model";
import { marksAllow } from "./marks";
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
 * `**bold**` and the like: the markers go, the text between them gains the mark (keeping its line
 * breaks, inline nodes and other marks), and what you type next is plain.
 */
export function markRule(pattern: RegExp, type: MarkType): InputRule {
  return new InputRule(
    pattern,
    (state, match, start, end) => {
      const $start = state.doc.resolve(start);
      if (isInCode($start)) return null;
      if (!marksAllow($start.marks(), type)) return null;
      // The rule fires on the closing marker's last character, which isn't in the document yet; `end`
      // is where it would go. The markers are the same length on each side.
      const text = match[1];
      if (text === undefined) return null;
      const marker = (match[0].length - text.length) / 2;
      const tr = state.tr.delete(end - marker + 1, end).delete(start, start + marker);
      return tr.addMark(start, end - 2 * marker + 1, type.create()).removeStoredMark(type);
    },
    // Inside inline code the markers are just text.
    { inCodeMark: false },
  );
}
