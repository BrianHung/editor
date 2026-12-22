import { deleteBackward, enter, indent, inputRule, nodeSpecs, outdent, union } from "@editor-components/core";
import { blockType, turnInto } from "../block-types";
import { InputRule, wrappingInputRule } from "prosemirror-inputrules";
import type { Attrs, Node, NodeType } from "prosemirror-model";
import { holdsItems, indentListItem, isItemOf, joinAfterList, outdentListItem } from "../utils/list";
import { liftAtLineStart } from "../utils/lift";
import { isTaskList } from "../utils/task";
import { nodeType, sharedAttrs } from "../utils/schema";
import { listTypes } from "../utils/list-types";
import { markdownRules, skipBlankLine, type Token } from "@editor-components/markdown/rules";
import { bulletAt, listMarkers } from "../utils/markdown";
import { isItem, toggleBulletList, toggleOrderedList, continueList, orderedListAttrs, orderedListAttrsOf } from "./commands";

/**
 * Backspace at the start of an item: it becomes text where it is, as in Notion and as
 * prosemirror-schema-list's `liftListItem` lifts a top-level item. At the top level it leaves the
 * list; nested, it is a line of the item it was under. The lines under its first come with it, so
 * none is left the title of an item of its own.
 */
const liftWholeItem = liftAtLineStart(($cursor) => $cursor.index(-1) === 0 && isItem($cursor.node(-1)));

/**
 * Backspace at the start of a later block in an item (a line under a bullet, a toggle's body): it
 * moves out of the item to the list's level, with the blocks after it, as in Notion. A second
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

/**
 * Bulleted and numbered lists: `- `, `* ` or `1. ` as you type (in an item of the other kind, turning
 * its list into that kind); Enter starts the next item (on an empty item, leaves the list); Backspace
 * at an item's start takes it out of the list, with the lines under it, and at a later line's start
 * moves that line out of the item; Tab and Shift+Tab nest and un-nest (core's `indent` and `outdent`); ⌘⇧8 and ⌘⇧7.
 */
export function list() {
  return union(
    // A list that starts with a to-do is a wrapper, not a list: each to-do is one of its own. `tight`
    // is whether Markdown writes the items without blank lines between them, as prosemirror-markdown's
    // schema has it.
    nodeSpecs.of({
      bullet_list: {
        attrs: { tight: { default: true, validate: "boolean" } },
        content: "list_item+",
        group: "block",
        parseDOM: [{ tag: "ul", getAttrs: (dom) => !isTaskList(dom) && null }],
        toDOM: () => ["ul", 0],
      },
    }),
    nodeSpecs.of({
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
    }),
    nodeSpecs.of({ list_item: { content: "paragraph block*", defining: true, parseDOM: [{ tag: "li" }], toDOM: () => ["li", 0] } }),
    enter.handler(continueList),
    deleteBackward.handler(liftWholeItem),
    deleteBackward.handler(liftItemBody),
    deleteBackward.handler(joinAfterList(holdsItems)),
    indent.handler(indentListItem),
    outdent.handler(outdentListItem),
    toggleBulletList.keymap,
    toggleOrderedList.keymap,
    inputRule.of(({ schema }) => [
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
    blockType.of({
      ...listTypes.bullet,
      group: "list",
      node: "bullet_list",
      turnInto: turnInto(toggleBulletList, { into: "bullet_list", children: true }),
      isActive: (state) => isItemOf(state, "bullet_list"),
    }),
    blockType.of({
      ...listTypes.ordered,
      group: "list",
      node: "ordered_list",
      turnInto: turnInto(toggleOrderedList, { into: "ordered_list", children: true }),
      isActive: (state) => isItemOf(state, "ordered_list"),
    }),
    list.markdown,
  );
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
list.markdown = markdownRules.of({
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
