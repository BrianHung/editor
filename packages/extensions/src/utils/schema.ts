import { type Attrs, type MarkType, type Node, type NodeType, type Schema, type Mark, type ResolvedPos, NodeRange } from "prosemirror-model";
import { editorError, isInCode } from "@editor-components/core/internal";
import { InputRule } from "prosemirror-inputrules";
import { type EditorState, type Transaction, TextSelection } from "prosemirror-state";
import type { Command } from "@editor-components/core";
import { liftTarget } from "prosemirror-transform";

/*
 * A node or mark type by name, for an extension's rules and commands to find a type it defines itself,
 * so a missing one is a mistake to say, not a case to handle.
 */

export function nodeType(schema: Schema, name: string): NodeType {
  const type = schema.nodes[name];
  if (!type)
    throw editorError(
      "extensions/not-in-schema",
      `The node "${name}" isn't in this editor's schema: add the extension that defines it to the editor's own extension.`,
      { kind: RangeError },
    );
  return type;
}

export function markType(schema: Schema, name: string): MarkType {
  const type = schema.marks[name];
  if (!type)
    throw editorError(
      "extensions/not-in-schema",
      `The mark "${name}" isn't in this editor's schema: add the extension that defines it to the editor's own extension.`,
      { kind: RangeError },
    );
  return type;
}

/** The attributes of `node` that `type` has too (a block id, a list's tightness), for a node that changes type but stays the same node. */
export function sharedAttrs(node: Node, type: NodeType): Attrs {
  return Object.fromEntries(Object.entries(node.attrs).filter(([name]) => name in (type.spec.attrs ?? {})));
}

/** Whether text with `marks` can take `type` too: none of them (inline code) excludes it. */
export const marksAllow = (marks: readonly Mark[], type: MarkType) => marks.every((mark) => mark.type === type || !mark.type.excludes(type));

/** Whether some text from `from` to `to` can carry `type`: its block allows it and no mark on it excludes it. */
export function canMark(doc: Node, from: number, to: number, type: MarkType): boolean {
  let can = false;
  doc.nodesBetween(from, to, (node, _pos, parent) => {
    if (can) return false;
    if (node.isInline && parent?.type.allowsMarkType(type)) can = marksAllow(node.marks, type);
    return true;
  });
  return can;
}

/** Whether what is typed at `$cursor` can carry `type`, given the marks it would have. */
export const canMarkAt = ($cursor: ResolvedPos, marks: readonly Mark[], type: MarkType) =>
  $cursor.parent.inlineContent && $cursor.parent.type.allowsMarkType(type) && marksAllow(marks, type);

/**
 * Whether a wrapper's first block is its title, with what follows as its children: a list item
 * (a paragraph, then anything), a flat list's item (in prosemirror-flat-list's `flatList` group) or
 * a toggle heading. A quote or callout takes any block first.
 */
export function hasTitle(wrapper: Node) {
  if (wrapper.type.isInGroup("flatList")) return true;
  const start = wrapper.type.contentMatch;
  const after = wrapper.firstChild && start.matchType(wrapper.firstChild.type);
  if (!after) return false;
  for (let i = 0; i < after.edgeCount; i++) if (!start.matchType(after.edge(i).type)) return true;
  return false;
}

/** The block whose first line `$pos` is in (a list item, a to-do, a toggle): the textblock's parent when it is that parent's first child, else null. */
export const blockOfFirstLine = ($pos: ResolvedPos): Node | null => ($pos.depth >= 2 && $pos.index(-1) === 0 ? $pos.node(-1) : null);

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

/**
 * With the cursor at the start of a line that `at` accepts, lift that line and the blocks after it
 * in their parent out of the parent, as one range.
 */
export const liftAtLineStart =
  (at: ($cursor: ResolvedPos) => boolean): Command =>
  (state, dispatch) => {
    const $cursor = state.selection instanceof TextSelection ? state.selection.$cursor : null;
    if (!$cursor || $cursor.parentOffset > 0 || $cursor.depth < 2 || !at($cursor)) return false;
    const range = new NodeRange(state.doc.resolve($cursor.before()), state.doc.resolve($cursor.end(-1)), $cursor.depth - 1);
    const target = liftTarget(range);
    if (target == null) return false;
    dispatch?.(state.tr.lift(range, target).scrollIntoView());
    return true;
  };

/**
 * Move the textblock at `pos` to the end of the textblock ending at `end`, which is before it: made
 * that block's type first (`setBlockType`), as a block turned into one is, so a code block's
 * newlines become the schema's line breaks and what can't go there is dropped.
 */
export function joinTextblockTo(tr: Transaction, end: number, pos: number): Transaction {
  const type = tr.doc.resolve(end).parent.type;
  if (tr.doc.nodeAt(pos)?.type !== type) tr.setBlockType(pos + 1, pos + 1, type);
  const block = tr.doc.nodeAt(pos);
  if (!block) return tr;
  // The block moved on by the content put in before it.
  const at = pos + block.content.size;
  return tr.insert(end, block.content).deleteRange(at, at + block.nodeSize);
}
