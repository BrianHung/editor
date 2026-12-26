import { attrsReader, Command, Prec, deleteBackward, enter, indent, inputRule, nodeSpecs, outdent, type Extension } from "@editor-components/core";
import { chainCommands, splitBlock } from "prosemirror-commands";
import { type AttributeSpec, type Node, NodeRange, type Attrs, type NodeType, type NodeSpec } from "prosemirror-model";
import { splitListItem as pmSplitListItem } from "prosemirror-schema-list";
import type { EditorState } from "prosemirror-state";
import { liftTarget } from "prosemirror-transform";
import { forListItem, outdentListItem, outdentNestedItem, toggleList, indentListItem, isItemOf, joinAfterList, listTypes } from "./shared";
import { holdsItems } from "../utils/structure";
import { blockType } from "../blocks/types";
import { turnInto, turnIntoRule } from "../blocks/turn-into";
import { InputRule, wrappingInputRule } from "prosemirror-inputrules";
import { liftAtLineStart, nodeType, sharedAttrs } from "../utils/schema";
import { isTaskList } from "./task";
import { markdownRule, skipBlankLine, type Token } from "@editor-components/markdown/rules";
import { bulletAt, listMarkers } from "../utils/markdown";

const isItem = (node: Node) => node.type === node.type.schema.nodes.list_item;

/** Whether the selection is an empty line that is a list item's own. */
const inEmptyItem = (state: EditorState) => {
  const { $from, empty } = state.selection;
  // The item's first line, not a later child of it (a toggle's body), which ProseMirror's split also declines.
  return empty && !$from.parent.content.size && $from.depth >= 2 && isItem($from.node(-1)) && $from.index(-1) === 0;
};

/** An empty item's line lifted out a level: out of the list from a top-level item. */
const liftEmpty: Command = (state, dispatch, view) => inEmptyItem(state) && outdentListItem(state, dispatch, view);

/** The lines from the cursor's to its item's end, when the cursor is in a list item. */
function itemRest(doc: Node, pos: number): NodeRange | null {
  const $pos = doc.resolve(pos);
  if ($pos.depth < 2 || !isItem($pos.node(-1))) return null;
  return new NodeRange(doc.resolve($pos.before()), doc.resolve($pos.end(-1)), $pos.depth - 1);
}

/**
 * An empty item's lines lifted out of every list it is in: each in turn to the nearest place
 * prosemirror-transform's `liftTarget` finds, until they are in no list item.
 */
const leaveEmpty: Command = (state, dispatch) => {
  const first = inEmptyItem(state) && itemRest(state.doc, state.selection.from);
  if (!first || liftTarget(first) == null) return false;
  if (dispatch) {
    const tr = state.tr;
    for (let range: NodeRange | null = first; range; range = itemRest(tr.doc, tr.selection.from)) {
      const target = liftTarget(range);
      if (target == null) break;
      tr.lift(range, target);
    }
    dispatch(tr.scrollIntoView());
  }
  return true;
};

/**
 * Whether the selection is in a later child of a list item (a toggle's body, a line under a bullet),
 * other than an empty last one, which Enter leaves as an empty item's line does.
 */
const inItemBody = (state: EditorState) => {
  const { $from } = state.selection;
  if ($from.depth < 2 || !isItem($from.node(-1)) || $from.index(-1) === 0) return false;
  return $from.parent.content.size > 0 || $from.indexAfter(-1) < $from.node(-1).childCount;
};

// ProseMirror's split leaves a top-level empty item to the next command; lifting it here makes the
// command whole, for a key of its own (Shift+Enter in a message box). In an item's body it splits
// only the line, leaving the item whole: only an item's first line starts the next.
// That is the base keymap's split, but for an empty line, which its `liftEmptyBlock` would lift
// out of the item, splitting the item there.
const splitItem: Command = (state, dispatch, view) => {
  if (!inItemBody(state)) return forListItem(pmSplitListItem)(state, dispatch, view);
  const { parent } = state.selection.$from;
  return !parent.content.size && !parent.type.spec.code && splitBlock(state, dispatch, view);
};

const toggleBulletList = Command.define({
  name: "toggleBulletList",
  keys: ["Mod-Shift-8"],
  prec: Prec.default,
  fallback: toggleList("bullet_list"),
});

const toggleOrderedList = Command.define({
  name: "toggleOrderedList",
  keys: ["Mod-Shift-7"],
  prec: Prec.default,
  fallback: toggleList("ordered_list"),
});

/**
 * Start the next list item at the selection, or move an empty one out a level (Enter).
 * prosemirror-schema-list's `splitListItem` is the first half.
 */
const continueList: Command = chainCommands(splitItem, liftEmpty);

/** Start the next list item at the selection, or take an empty one out of the whole list, as a chat box's Enter does. */
const continueOrLeaveList: Command = chainCommands(leaveEmpty, splitItem);

const orderedListAttrs = {
  order: { default: 1, validate: "number" },
  tight: { default: true, validate: "boolean" },
} as const satisfies Record<string, AttributeSpec>;

const orderedListAttrsOf = attrsReader(orderedListAttrs);

/**
 * Backspace at the start of an item: it becomes text where it is, as
 * prosemirror-schema-list's `liftListItem` lifts a top-level item. At the top level it leaves the
 * list; nested, it is a line of the item it was under. The lines under its first come with it, so
 * none is left the title of an item of its own.
 */
const liftWholeItem = liftAtLineStart(($cursor) => $cursor.index(-1) === 0 && isItem($cursor.node(-1)));

/**
 * Backspace at the start of a later block in an item (a line under a bullet, a toggle's body): it
 * moves out of the item to the list's level, with the blocks after it. A second
 * Backspace joins it to the line above.
 */
const liftItemBody = liftAtLineStart(($cursor) => $cursor.index(-1) > 0 && isItem($cursor.node(-1)));

/**
 * Typing a list's marker at the start of an item of another kind of list turns that list into the
 * kind, rather than starting a list inside the item.
 */
const convertingInputRule = (regexp: RegExp, type: NodeType, getAttrs?: (match: RegExpMatchArray) => Attrs) =>
  new InputRule(regexp, (state, match, start, end) => {
    const $start = state.doc.resolve(start);
    if ($start.depth < 2 || $start.index(-1) !== 0 || $start.node(-1).type !== state.schema.nodes.list_item) return null;
    const list = $start.node(-2);
    if (list.type === type || !holdsItems(list) || !type.validContent(list.content)) return null;
    return state.tr.delete(start, end).setNodeMarkup($start.before(-2), type, { ...sharedAttrs(list, type), ...getAttrs?.(match) });
  });

// One object for every call, so adding the feature twice adds one spec.
const listItemSpecs = { list_item: { content: "paragraph block*", defining: true, parseDOM: [{ tag: "li" }], toDOM: () => ["li", 0] } } satisfies Record<
  string,
  NodeSpec
>;

const orderedListSpecs = {
  ordered_list: {
    attrs: orderedListAttrs,
    content: "list_item+",
    group: "block",
    parseDOM: [
      {
        tag: "ol",
        getAttrs: (dom) => {
          if (isTaskList(dom)) return false;
          const start = Number.parseInt(dom.getAttribute("start") ?? "", 10);
          return { order: Number.isNaN(start) ? 1 : start };
        },
      },
    ],
    toDOM: (node) => {
      const { order } = orderedListAttrsOf(node);
      return order === 1 ? ["ol", 0] : ["ol", { start: order }, 0];
    },
  },
} satisfies Record<string, NodeSpec>;

const bulletListSpecs = {
  bullet_list: {
    attrs: { tight: { default: true, validate: "boolean" } },
    content: "list_item+",
    group: "block",
    parseDOM: [{ tag: "ul", getAttrs: (dom) => !isTaskList(dom) && null }],
    toDOM: () => ["ul", 0],
  },
} satisfies Record<string, NodeSpec>;

/** The selected blocks as a bulleted list, from any block: what "Turn into" and `- ` run. */
const turnIntoBulletList = turnInto(toggleBulletList, { into: "bullet_list", children: true });

/** The selected blocks as a numbered list, from any block: what "Turn into" and `1. ` run. */
const turnIntoOrderedList = turnInto(toggleOrderedList, { into: "ordered_list", children: true });

// Made once, so the feature added twice adds the same parts, which the configuration takes once.
let made: Extension | undefined;

/**
 * Bulleted and numbered lists: `- `, `* ` or `1. ` as you type (in an item of the other kind, turning
 * its list into that kind); Enter starts the next item (on an empty item, leaves the list); Backspace
 * at an item's start takes it out of the list, with the lines under it, and at a later line's start
 * moves that line out of the item; Tab and Shift+Tab nest and un-nest (core's `indent` and `outdent`); ⌘⇧8 and ⌘⇧7.
 */
export function list(): Extension {
  return (made ??= [
    // A list that starts with a to-do is a wrapper, not a list: each to-do is one of its own. `tight`
    // is whether Markdown writes the items without blank lines between them, as prosemirror-markdown's
    // schema has it.
    nodeSpecs.of(bulletListSpecs),
    nodeSpecs.of(orderedListSpecs),
    nodeSpecs.of(listItemSpecs),
    enter.handler.of(continueList),
    deleteBackward.handler.of(liftWholeItem),
    deleteBackward.handler.of(liftItemBody),
    deleteBackward.handler.of(joinAfterList(holdsItems)),
    indent.handler.of(indentListItem),
    outdent.handler.of(outdentNestedItem),
    toggleBulletList.keyBinding,
    toggleOrderedList.keyBinding,
    inputRule.compute([], ({ schema }) => [
      convertingInputRule(/^\s*[-+*]\s$/, nodeType(schema, "bullet_list")),
      convertingInputRule(/^(\d+)\.\s$/, nodeType(schema, "ordered_list"), (m) => ({ order: Number(m[1]) })),
      wrappingInputRule(/^\s*[-+*]\s$/, nodeType(schema, "bullet_list")),
      wrappingInputRule(
        /^(\d+)\.\s$/,
        nodeType(schema, "ordered_list"),
        (m) => ({ order: Number(m[1]) }),
        (m, node) => node.childCount + orderedListAttrsOf(node).order === Number(m[1]),
      ),
    ]),
    // From a line the rules above can't wrap: a to-do, a list item's line in a list of its kind's items.
    turnIntoRule(/^\s*[-+*]\s$/, () => turnIntoBulletList),
    turnIntoRule(/^(\d+)\.\s$/, () => turnIntoOrderedList),
    blockType.of({
      ...listTypes.bullet,
      command: toggleBulletList,
      group: "list",
      node: "bullet_list",
      turnInto: turnIntoBulletList,
      active: (state) => isItemOf(state, "bullet_list"),
    }),
    blockType.of({
      ...listTypes.ordered,
      command: toggleOrderedList,
      group: "list",
      node: "ordered_list",
      turnInto: turnIntoOrderedList,
      active: (state) => isItemOf(state, "ordered_list"),
    }),
    list.markdown,
  ]);
}

/**
 * Whether markdown-it read the list opening at `i` as tight: its items' paragraphs hidden. A list
 * of empty items has none, and is tight.
 */
function listIsTight(tokens: readonly Token[], i: number): boolean {
  const level = tokens[i]?.level ?? 0;
  for (let token = tokens[++i]; token && token.level > level; token = tokens[++i])
    if (token.type === "paragraph_open" && token.level === level + 2) return token.hidden;
  return true;
}

/**
 * `list`, loose when an item's numbered list from other than 1 follows its paragraph: CommonMark lets
 * only a `1.` interrupt a paragraph, so the nested list needs a blank line before it.
 */
function looseWhereNeeded(list: Node): Node {
  let interrupts = false;
  list.forEach((item) => {
    item.forEach((child, _, i) => {
      if (i && child.type.name === "ordered_list" && orderedListAttrsOf(child).order !== 1 && item.child(i - 1).type.name === "paragraph") interrupts = true;
    });
  });
  return interrupts && orderedListAttrsOf(list).tight ? list.type.create({ ...list.attrs, tight: false }, list.content, list.marks) : list;
}

/** Whether `node` is written as a fence: code, captioned or not. */
const isFence = (node: Node) => node.type.name === "code_block" || node.type.name === "code_figure";

/**
 * Bulleted lists as `- `, numbered lists from their first number (`3. `), tight or loose as the
 * list's `tight` says. A list right after one of its kind takes the other marker (`*`, `1)`), so the
 * two stay apart.
 */
list.markdown = markdownRule.of({
  nodes: {
    bullet_list: (state, node, parent, index) => {
      const bullet = bulletAt(parent, index);
      state.renderList(looseWhereNeeded(node), "  ", () => bullet);
    },
    ordered_list: (state, node, parent, index) => {
      const start = orderedListAttrsOf(node).order;
      const end = listMarkers(parent)[index] ?? ". ";
      const width = String(start + node.childCount - 1).length;
      state.renderList(looseWhereNeeded(node), " ".repeat(width + 2), (i) => `${String(start + i).padStart(width, " ")}${end}`);
    },
    list_item: (state, node, parent) => {
      // An item that opens with a block (`- > q`) reads as the empty paragraph the schema puts
      // first, then the block: the block goes on the marker's line, as it came, since an item
      // whose first line is empty ends at the blank line after it.
      const first = node.childCount > 1 && node.firstChild?.isTextblock && !node.firstChild.content.size ? 1 : 0;
      node.forEach((child, _, i) => {
        if (i < first) return;
        // The blank line between an item's blocks would make markdown-it read the list as loose; a
        // fence needs none, as it interrupts a paragraph and ends itself.
        if (orderedListAttrsOf(parent).tight && i > first && (isFence(child) || isFence(node.child(i - 1)))) skipBlankLine(state);
        state.render(child, node, i);
      });
    },
  },
  tokens: {
    bullet_list: { block: "bullet_list", getAttrs: (_, tokens, i) => ({ tight: listIsTight(tokens, i) }) },
    ordered_list: { block: "ordered_list", getAttrs: (token, tokens, i) => ({ order: Number(token.attrGet("start") ?? 1), tight: listIsTight(tokens, i) }) },
    list_item: { block: "list_item" },
  },
});

/** An ordered list's first number, and whether Markdown writes it `tight`, its items without blank lines between. */
list.orderedAttrsOf = orderedListAttrsOf;

/** Enter in a list item: a new item, or out of the list from an empty one. */
list.continueItem = continueList;

/** Enter in a list item, leaving the list from an empty item first. */
list.continueOrExit = continueOrLeaveList;

/** Wrap the selection in a bulleted list, lift it out of one, or turn the list it is in into one: ⌘⇧8. Move it with `list.toggleBullet.keys(keys)`. */
list.toggleBullet = toggleBulletList;

/** Wrap the selection in a numbered list, lift it out of one, or turn the list it is in into one: ⌘⇧7. Move it with `list.toggleOrdered.keys(keys)`. */
list.toggleOrdered = toggleOrderedList;
