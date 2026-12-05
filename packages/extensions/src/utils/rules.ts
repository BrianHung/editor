import { InputRule } from "prosemirror-inputrules";
import type { Attrs, MarkType, NodeType } from "prosemirror-model";

/**
 * `# ` and the like: the line becomes that kind of block, as prosemirror-inputrules'
 * textblockTypeInputRule does, but it stays the same block: attributes both types have (a block id,
 * say) are kept, so changing its type never makes a new block.
 */
export function textblockRule(pattern: RegExp, type: NodeType, attrsOf: (match: RegExpMatchArray) => Attrs = () => ({})): InputRule {
  return new InputRule(pattern, (state, match, start, end) => {
    const $start = state.doc.resolve(start);
    if ($start.parent.type.spec.code) return null;
    if (!$start.node(-1).canReplaceWith($start.index(-1), $start.indexAfter(-1), type)) return null;
    const kept = Object.fromEntries(Object.entries($start.parent.attrs).filter(([name]) => name in (type.spec.attrs ?? {})));
    return state.tr.delete(start, end).setBlockType(start, start, type, { ...kept, ...attrsOf(match) });
  });
}

/** `**bold**` and the like: the markers go, the text keeps the mark, and what you type next is plain. */
export function markRule(pattern: RegExp, type: MarkType): InputRule {
  return new InputRule(pattern, (state, match, start, end) => {
    const $start = state.doc.resolve(start);
    if ($start.parent.type.spec.code) return null;
    // Inside inline code (which excludes every other mark) the markers are just text.
    const marks = $start.marks();
    if (marks.some((m) => m.type !== type && m.type.excludes(type))) return null;
    // The rule fires on the closing marker, which isn't in the document yet; `end` is where it would go.
    return state.tr.replaceWith(start, end, state.schema.text(match[1]!, type.create().addToSet(marks))).removeStoredMark(type);
  });
}
