import { chainCommands } from "prosemirror-commands";
import { type AttributeSpec, type Fragment, type Node, NodeRange, type NodeType, type Schema } from "prosemirror-model";
import { findWrapping } from "prosemirror-transform";
import { liftListItem, sinkListItem, wrapInList, wrapRangeInList } from "prosemirror-schema-list";
import { type EditorState, TextSelection, type Transaction } from "prosemirror-state";
import { attrsReader, type Command } from "@editor-components/core";
import type { BlockType } from "../blocks/types";
import { joinTextblockTo, sharedAttrs } from "../utils/schema";
import { holdsItems, lineOf, setItemsListType } from "../utils/structure";

/*
 * What the list extensions share: the nested lists' commands, the words of every list's block
 * type, and a flat list's attributes, which to-dos and folding read.
 */

/**
 * The list whose item the selection starts the line of. A block further down an item is its child,
 * not in the list.
 */
const lineList = (state: EditorState) => {
  const $from = lineOf(state.selection);
  if ($from.depth < 2 || $from.index(-1) !== 0 || !holdsItems($from.node(-2))) return null;
  return { node: $from.node(-2), pos: $from.before(-2) };
};

/** Whether the selection starts in the line of an item of `list`. */
export const isItemOf = (state: EditorState, list: string) => lineList(state)?.node.type.name === list;

/** A prosemirror-schema-list command for the schema's `list_item`, or false when it has none. */
export const forListItem =
  (make: typeof liftListItem): Command =>
  (state, dispatch, view) => {
    const item = state.schema.nodes.list_item;
    return !!item && make(item)(state, dispatch, view);
  };

/** Nest the list item at the selection one level deeper: `indent`'s handler in a list (Tab). */
export const indentListItem: Command = forListItem(sinkListItem);

/**
 * Move the list item at the selection one level out, or out of its list (Shift+Tab). Items lifted
 * into a list of another kind keep their own: a bullet out of a toggle stays a bullet,
 * the toggle list split around it.
 */
export const outdentListItem: Command = (state, dispatch, view) => {
  const item = state.schema.nodes.list_item;
  if (!item) return false;
  const { $from, $to } = state.selection;
  const range = $from.blockRange($to, (node) => node.firstChild?.type === item);
  const into = range && range.depth >= 2 && $from.node(range.depth - 1).type === item ? $from.node(range.depth - 2) : null;
  if (!range || !into || into.type === range.parent.type || !dispatch) return liftListItem(item)(state, dispatch, view);
  const lifted: Transaction[] = [];
  if (!liftListItem(item)(state, (tr) => void lifted.push(tr), view) || !lifted[0]) return false;
  dispatch(keepListKind(lifted[0], range.parent).scrollIntoView());
  return true;
};

/**
 * Un-nest the list item at the selection one level (Shift+Tab). An item at the top of its list
 * declines, leaving the key to what is bound after it: it leaves its list by Backspace, or by Enter
 * when empty, as a flat list's does.
 */
export const outdentNestedItem: Command = (state, dispatch, view) => {
  const item = state.schema.nodes.list_item;
  const { $from, $to } = state.selection;
  const range = item && $from.blockRange($to, (node) => node.firstChild?.type === item);
  if (!range || range.depth < 2 || $from.node(range.depth - 1).type !== item) return false;
  return outdentListItem(state, dispatch, view);
};

/** `tr` with the items it lifted, where its selection is, split out of their new list into one like `own`. */
function keepListKind(tr: Transaction, own: Node): Transaction {
  const { $from, $to } = tr.selection;
  const depth = $from.depth - 2;
  if (depth < 0 || $from.node(depth + 1).type !== own.type.schema.nodes.list_item || $from.sharedDepth($to.pos) < depth) return tr;
  return setItemsListType(tr, { pos: $from.before(depth), start: $from.before(depth + 1), end: $to.after(depth + 1) }, own.type, own.attrs);
}

/**
 * Wrap the selected blocks in a list of `type`, an item each, the textblocks among them that aren't
 * paragraphs (a heading, a to-do) made paragraphs first, as an item starts with one. Fails when none
 * needs it, where `wrapInList` does the wrapping.
 */
const wrapAsParagraphs =
  (type: NodeType): Command =>
  (state, dispatch) => {
    const { paragraph } = state.schema.nodes;
    const { $from, $to } = state.selection;
    const range = $from.blockRange($to);
    if (!paragraph || !range) return false;
    const { parent, startIndex, endIndex } = range;
    let content = parent.content;
    // Where each block to make a paragraph starts, inside it.
    const starts: number[] = [];
    for (let i = startIndex, pos = range.start; i < endIndex; pos += parent.child(i++).nodeSize) {
      const child = parent.child(i);
      if (!child.isTextblock || child.type === paragraph) continue;
      if (!parent.canReplaceWith(i, i + 1, paragraph)) return false;
      content = content.replaceChild(i, paragraph.create(sharedAttrs(child, paragraph), child.content));
      starts.push(pos + 1);
    }
    if (!starts.length) return false;
    // `findWrapping`'s question, asked of the blocks as they would be.
    const start = range.$from.start(range.depth);
    const as = parent.copy(content);
    if (!findWrapping(range, type, null, new NodeRange(as.resolve(range.start - start), as.resolve(range.end - start), 0))) return false;
    if (dispatch) {
      // Each stays the size it was, so the range's positions hold.
      const tr = state.tr;
      for (const pos of starts) tr.setBlockType(pos, pos, paragraph, (node) => sharedAttrs(node, paragraph));
      const made = tr.doc.resolve(range.start).blockRange(tr.doc.resolve(range.end));
      if (!made || !wrapRangeInList(tr, made, type)) return false;
      dispatch(tr.scrollIntoView());
    }
    return true;
  };

/**
 * Wrap in the list type of this name, lift out of it when the selection is on one's line, or turn
 * the list it is in into one. Each selected block is an item, a heading or to-do made its paragraph.
 * A block further down an item is wrapped in a list of its own, under the item.
 */
export const toggleList =
  (name: string): Command =>
  (state, dispatch, view) => {
    const type = state.schema.nodes[name];
    if (!type) return false;
    const list = lineList(state);
    if (list && list.node.type !== type && type.validContent(list.node.content)) {
      dispatch?.(state.tr.setNodeMarkup(list.pos, type, sharedAttrs(list.node, type)));
      return true;
    }
    if (list?.node.type === type) return outdentListItem(state, dispatch, view);
    return chainCommands(wrapAsParagraphs(type), wrapInList(type))(state, dispatch, view);
  };

/**
 * Backspace at the start of a textblock just after a list (`isList`, the list model's own test)
 * joins its text to the list's last line, as it does after any text, rather than moving it into the
 * list as an item.
 */
export const joinAfterList =
  (isList: (node: Node) => boolean): Command =>
  (state, dispatch) => {
    const $cursor = state.selection instanceof TextSelection ? state.selection.$cursor : null;
    if (!$cursor || $cursor.parentOffset > 0) return false;
    const before = $cursor.node(-1).maybeChild($cursor.index(-1) - 1);
    if (!before || !isList(before)) return false;
    // The end of the list's last line: down its last children to a textblock.
    let end = $cursor.before();
    let last: Node | null = before;
    while (last && !last.isTextblock) {
      end--;
      last = last.lastChild;
    }
    if (!last) return false;
    end--;
    if (dispatch) {
      const tr = joinTextblockTo(state.tr, end, $cursor.before());
      dispatch(tr.setSelection(TextSelection.create(tr.doc, end)).scrollIntoView());
    }
    return true;
  };

/** What a list's block type says, whichever schema makes the list: nested lists, flat ones, the to-do block. */
type ListTypeText = Pick<BlockType, "id" | "title" | "description" | "keywords" | "icon" | "markdown">;

export const listTypes = {
  bullet: {
    id: "bulleted-list",
    title: "Bulleted list",
    description: "Create a simple bulleted list.",
    keywords: ["ul", "unordered"],
    icon: "bulletList",
    markdown: "-",
  },
  ordered: {
    id: "numbered-list",
    title: "Numbered list",
    description: "Create a list with numbering.",
    keywords: ["ol", "ordered"],
    icon: "orderedList",
    markdown: "1.",
  },
  task: {
    id: "to-do-list",
    title: "To-do list",
    description: "Track tasks with a to-do list.",
    keywords: ["todo", "checkbox", "task"],
    icon: "todoList",
    markdown: "[]",
  },
  toggle: {
    id: "toggle-list",
    title: "Toggle list",
    description: "Toggles can hide and show content inside.",
    keywords: ["collapse", "expand", "fold"],
    icon: "toggleList",
  },
} satisfies Record<string, ListTypeText>;

/** prosemirror-flat-list's attributes, with the types it gives them. */
export const flatListAttrs = {
  kind: { default: "bullet", splittable: true, validate: "string" },
  order: { default: null, validate: "number|null" },
  checked: { default: false, validate: "boolean" },
  collapsed: { default: false, validate: "boolean" },
} as const satisfies Record<string, AttributeSpec & { splittable?: boolean | undefined }>;

export const flatListAttrsOf = attrsReader(flatListAttrs);

/**
 * A flat list's plain item of `content`, a line with blocks under it and no marker, as a page's text
 * holds its children; null in a schema without flat lists, or where `content` can't be one.
 */
export function plainItem(schema: Schema, content: Fragment): Node | null {
  const type = schema.nodes.list;
  if (!type?.isInGroup("flatList") || !type.validContent(content)) return null;
  return type.create({ kind: "plain" }, content);
}
