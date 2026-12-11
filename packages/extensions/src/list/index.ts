import { defineInputRule, defineKeymap, defineNodes, deleteBackward, enter, indent, outdent, union } from "@editor-components/core";
import { blockTypes, turnInto } from "../block-types";
import { chainCommands, joinTextblockBackward } from "prosemirror-commands";
import { InputRule, wrappingInputRule } from "prosemirror-inputrules";
import { type Attrs, Fragment, NodeRange, type NodeType } from "prosemirror-model";
import { splitListItem as pmSplitListItem, sinkListItem } from "prosemirror-schema-list";
import { type Command, type EditorState, TextSelection } from "prosemirror-state";
import { liftTarget } from "prosemirror-transform";
import { forListItem, isItemOf, liftItem, toggleList } from "../utils/list";
import { isTaskList } from "../utils/task";
import { nodeType } from "../utils/schema";

/** Whether the selection is an empty line that is a list item's own. */
const inEmptyItem = (state: EditorState) => {
  const { $from, empty } = state.selection;
  // The item's first line, not a later child of it (a toggle's body), which ProseMirror's split also declines.
  return empty && !$from.parent.content.size && $from.depth >= 2 && $from.node(-1).type === state.schema.nodes.list_item && $from.index(-1) === 0;
};
/** An empty item's line lifted out a level: out of the list from a top-level item. */
const liftEmpty: Command = (state, dispatch, view) => inEmptyItem(state) && liftItem(state, dispatch, view);
/**
 * An empty item's lines lifted out of every list it is in, as one `lift`: the lists split around
 * them. prosemirror-transform's `liftTarget` finds the nearest depth a range fits; this one is the
 * outermost list's parent, checked the way `liftTarget` checks each depth it passes.
 */
const leaveEmpty: Command = (state, dispatch) => {
  if (!inEmptyItem(state)) return false;
  const { $from } = state.selection;
  const item = state.schema.nodes.list_item;
  let outer = $from.depth - 1;
  for (let d = outer - 1; d > 0; d--) if ($from.node(d).type === item) outer = d;
  const range = new NodeRange(state.doc.resolve($from.before()), state.doc.resolve($from.end(-1)), $from.depth - 1);
  const target = outer - 2;
  if (target < 0 || !canLift(range, target)) return false;
  dispatch?.(state.tr.lift(range, target).scrollIntoView());
  return true;
};

/** Whether `range` can be lifted to `target`: `liftTarget`'s test, at that depth. */
function canLift(range: NodeRange, target: number): boolean {
  const children = [];
  for (let i = range.startIndex; i < range.endIndex; i++) children.push(range.parent.child(i));
  const content = Fragment.fromArray(children);
  for (let depth = range.depth, before = 0, after = 0; ; depth--) {
    const node = range.$from.node(depth);
    const index = range.$from.index(depth) + before;
    const end = range.$to.indexAfter(depth) - after;
    if (depth === target) return node.canReplace(index, end, content);
    const cuts = (index === 0 || node.canReplace(index, node.childCount)) && (end === node.childCount || node.canReplace(0, end));
    if (node.type.spec.isolating || !cuts) return false;
    if (index) before = 1;
    if (end < node.childCount) after = 1;
  }
}
/** Whether the selection is in a line with text that is a later child of a list item: a toggle's body, a line under a bullet. */
const inItemBody = (state: EditorState) => {
  const { $from } = state.selection;
  return $from.depth >= 2 && $from.node(-1).type === state.schema.nodes.list_item && $from.index(-1) > 0 && $from.parent.content.size > 0;
};
// ProseMirror's split leaves a top-level empty item to the next command; lifting it here makes the
// command whole, for a key of its own (Shift+Enter in a message box). In an item's body it splits
// only the line, as in Notion, leaving the item whole: only an item's first line starts the next.
const splitItem: Command = (state, dispatch, view) => !inItemBody(state) && forListItem(pmSplitListItem)(state, dispatch, view);
const sink = forListItem(sinkListItem);

/**
 * Backspace at the start of an item with more than its first line (a toggle and its body): the
 * item's lines come out of the list together, its first as text, as in Notion. ProseMirror's join
 * would lift the first line alone, leaving the next one the title of an item of its own.
 */
const liftWholeItem: Command = (state, dispatch) => {
  const $cursor = state.selection instanceof TextSelection ? state.selection.$cursor : null;
  if (!$cursor || $cursor.parentOffset > 0 || $cursor.depth < 2 || $cursor.index(-1) > 0) return false;
  const item = $cursor.node(-1);
  if (item.type !== state.schema.nodes.list_item || item.childCount < 2) return false;
  const range = new NodeRange(state.doc.resolve($cursor.start(-1)), state.doc.resolve($cursor.end(-1)), $cursor.depth - 1);
  const target = liftTarget(range);
  if (target == null) return false;
  dispatch?.(state.tr.lift(range, target).scrollIntoView());
  return true;
};

/** Whether a node is a list of items: bulleted, numbered or a toggle list. */
const isList = (node: { type: NodeType }) => node.type.spec.content === "list_item+";

/**
 * Backspace at the start of a later block in an item (a line under a bullet, a toggle's body): it
 * moves out of the item to the list's level, with the blocks after it, as in Notion. A second
 * Backspace joins it to the line above.
 */
const liftItemBody: Command = (state, dispatch) => {
  const $cursor = state.selection instanceof TextSelection ? state.selection.$cursor : null;
  if (!$cursor || $cursor.parentOffset > 0 || $cursor.depth < 2 || $cursor.index(-1) === 0) return false;
  if ($cursor.node(-1).type !== state.schema.nodes.list_item) return false;
  const range = new NodeRange(state.doc.resolve($cursor.before()), state.doc.resolve($cursor.end(-1)), $cursor.depth - 1);
  const target = liftTarget(range);
  if (target == null) return false;
  dispatch?.(state.tr.lift(range, target).scrollIntoView());
  return true;
};

/**
 * Backspace at the start of a textblock just after a list joins its text to the list's last line,
 * as it does after any text, rather than moving it into the list as an item.
 */
const joinAfterList: Command = (state, dispatch, view) => {
  const $cursor = state.selection instanceof TextSelection ? state.selection.$cursor : null;
  if (!$cursor || $cursor.parentOffset > 0 || $cursor.depth < 1) return false;
  const index = $cursor.index(-1);
  const before = index > 0 ? $cursor.node(-1).child(index - 1) : null;
  return !!before && isList(before) && joinTextblockBackward(state, dispatch, view);
};

/**
 * Typing a list's marker at the start of an item of another kind of list turns that list into the
 * kind, rather than starting a list inside the item.
 */
const convertingInputRule = (regexp: RegExp, type: NodeType, getAttrs?: (match: RegExpMatchArray) => Attrs) =>
  new InputRule(regexp, (state, match, start, end) => {
    const $start = state.doc.resolve(start);
    if ($start.depth < 2 || $start.index(-1) !== 0 || $start.node(-1).type !== state.schema.nodes.list_item) return null;
    const list = $start.node(-2);
    if (list.type === type || !isList(list) || !type.validContent(list.content)) return null;
    return state.tr.delete(start, end).setNodeMarkup($start.before(-2), type, getAttrs?.(match));
  });

/** Wrap the selection in a bulleted list, lift it out of one, or turn the list it is in into one. */
export const toggleBulletList: Command = toggleList("bullet_list");
/** Wrap the selection in a numbered list, lift it out of one, or turn the list it is in into one. */
export const toggleOrderedList: Command = toggleList("ordered_list");

/**
 * Start the next list item at the selection, or move an empty one out a level (Enter).
 * prosemirror-schema-list's `splitListItem` is the first half.
 */
export const continueList: Command = chainCommands(splitItem, liftEmpty);
/** Start the next list item at the selection, or take an empty one out of the whole list, as a chat box's Enter does. */
export const continueOrLeaveList: Command = chainCommands(leaveEmpty, splitItem);
/** Nest the list item at the selection one level deeper (Tab). */
export const indentListItem: Command = sink;
/** Move the list item at the selection one level out, or out of its list (Shift+Tab). */
export const outdentListItem: Command = liftItem;

/**
 * Bulleted and numbered lists: `- `, `* ` or `1. ` as you type (in an item of the other kind, turning
 * its list into that kind); Enter starts the next item (on an empty item, leaves the list); Backspace
 * at an item's start takes it out of the list, with the lines under it, and at a later line's start
 * moves that line out of the item; Tab and Shift+Tab nest and un-nest; ⌘⇧8 and ⌘⇧7.
 */
export function defineList() {
  return union(
    // A list of only to-dos is their wrapper, not a list: each item is a to-do of its own. `tight`
    // is whether Markdown writes the items without blank lines between them, as prosemirror-markdown's
    // schema has it.
    defineNodes({
      bullet_list: {
        attrs: { tight: { default: true, validate: "boolean" } },
        content: "list_item+",
        group: "block",
        parseDOM: [{ tag: "ul", getAttrs: (dom) => !isTaskList(dom) && null }],
        toDOM: () => ["ul", 0],
      },
    }),
    defineNodes({
      ordered_list: {
        attrs: { order: { default: 1, validate: "number" }, tight: { default: true, validate: "boolean" } },
        content: "list_item+",
        group: "block",
        parseDOM: [{ tag: "ol", getAttrs: (dom) => !isTaskList(dom) && { order: Number.parseInt(dom.getAttribute("start") ?? "", 10) || 1 } }],
        toDOM: (node) => (node.attrs.order === 1 ? ["ol", 0] : ["ol", { start: node.attrs.order }, 0]),
      },
    }),
    defineNodes({ list_item: { content: "paragraph block*", defining: true, parseDOM: [{ tag: "li" }], toDOM: () => ["li", 0] } }),
    enter.handler(continueList),
    deleteBackward.handler(liftWholeItem),
    deleteBackward.handler(liftItemBody),
    deleteBackward.handler(joinAfterList),
    indent.handler(sink),
    outdent.handler(liftItem),
    defineKeymap({ "Mod-Shift-8": toggleBulletList, "Mod-Shift-7": toggleOrderedList }),
    defineInputRule(({ schema }) => [
      convertingInputRule(/^\s*[-+*]\s$/, nodeType(schema, "bullet_list")),
      convertingInputRule(/^(\d+)\.\s$/, nodeType(schema, "ordered_list"), (m) => ({ order: Number(m[1]) })),
      wrappingInputRule(/^\s*[-+*]\s$/, nodeType(schema, "bullet_list")),
      wrappingInputRule(
        /^(\d+)\.\s$/,
        nodeType(schema, "ordered_list"),
        (m) => ({ order: Number(m[1]) }),
        (m, node) => node.childCount + node.attrs.order === Number(m[1]),
      ),
    ]),
    blockTypes.of({
      id: "bulleted-list",
      title: "Bulleted list",
      description: "Create a simple bulleted list.",
      group: "list",
      keywords: ["ul", "unordered"],
      icon: "bulletList",
      markdown: "-",
      keys: "Mod-Shift-8",
      node: "bullet_list",
      turnInto: turnInto(toggleBulletList, { into: "bullet_list", children: true }),
      isActive: (state) => isItemOf(state, "bullet_list"),
    }),
    blockTypes.of({
      id: "numbered-list",
      title: "Numbered list",
      description: "Create a list with numbering.",
      group: "list",
      keywords: ["ol", "ordered"],
      icon: "orderedList",
      markdown: "1.",
      keys: "Mod-Shift-7",
      node: "ordered_list",
      turnInto: turnInto(toggleOrderedList, { into: "ordered_list", children: true }),
      isActive: (state) => isItemOf(state, "ordered_list"),
    }),
  );
}
