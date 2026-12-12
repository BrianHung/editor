import { defineInputRule, defineKeymap, defineNodes, definePlugin, deleteBackward, enter, indent, outdent, union } from "@editor-components/core";
import { type BlockType, blockTypes, turnInto } from "../block-types";
import { joinTextblockBackward } from "prosemirror-commands";
import type { DOMOutputSpec, Node, TagParseRule } from "prosemirror-model";
import {
  createDedentListCommand,
  createIndentListCommand,
  createListEventPlugin,
  createListInputRuleHandler,
  createListSpec,
  createSplitListCommand,
  createToggleListCommand,
  isListNode,
  joinListUp,
  type ListAttributes,
  type ListInputRuleAttributesGetter,
  listToDOM,
} from "prosemirror-flat-list";
import { InputRule } from "prosemirror-inputrules";
import { type Command, type EditorState, TextSelection } from "prosemirror-state";
import type { ChecklistLabels } from "../checklist";
import { defineFolding, type ToggleLabels } from "../toggle-list/fold";
import { englishCheckbox, isTaskChecked, isTaskItem, toggleChecked } from "../utils/task";

export { toggleChecked };
export { isFolded, toggleFold } from "../toggle-list/fold";

/** `command` in an editor with `defineFlatList`'s `list`, and false in one without, where prosemirror-flat-list's own throw. */
const withFlatList =
  (command: Command): Command =>
  (state, dispatch, view) =>
    !!state.schema.nodes.list && command(state, dispatch, view);

/** The kinds of item a flat list has: prosemirror-flat-list's own. */
export type ListKind = "bullet" | "ordered" | "task" | "toggle";

/**
 * Make the selected blocks items of this kind, turn the items they are into this kind, or, when
 * they already are, take them out of their list (⌘⇧8, ⌘⇧7).
 */
export const toggleList = ({ kind }: { kind: ListKind }): Command => withFlatList(createToggleListCommand({ kind }));
// Strict, as a page of blocks has it: an item is never more than one level under the line above.
/** Nest the selected items one level deeper, under the item before them (Tab). */
export const indentList: Command = withFlatList(createIndentListCommand({ strict: true }));
const dedent = withFlatList(createDedentListCommand({ strict: true }));
/**
 * Move the selected items one level out (Shift+Tab). An item at the top stays where it is: it leaves
 * its list by Backspace, or by Enter when empty.
 */
export const outdentList: Command = withFlatList((state, dispatch, view) => {
  const { $from } = state.selection;
  let depth = $from.depth;
  while (depth > 0 && !isListNode($from.node(depth))) depth--;
  if (depth === 1 && $from.index(depth) === 0) return true;
  return dedent(state, dispatch, view);
});

/** The kind of item whose first line holds the selection's start, or null outside a list. */
export function listKindOf(state: EditorState): ListKind | null {
  const { $from } = state.selection;
  const item = $from.depth >= 2 && $from.index(-1) === 0 ? $from.node(-1) : null;
  return item && isListNode(item) ? item.attrs.kind : null;
}

/**
 * Backspace at the start of a textblock just after a list joins its text to the list's last line,
 * as it does after any text, rather than moving it into the list as an item.
 */
const joinAfterList: Command = (state, dispatch, view) => {
  const $cursor = state.selection instanceof TextSelection ? state.selection.$cursor : null;
  if (!$cursor || $cursor.parentOffset > 0) return false;
  const before = $cursor.index(-1) > 0 ? $cursor.node(-1).child($cursor.index(-1) - 1) : null;
  return !!before && isListNode(before) && joinTextblockBackward(state, dispatch, view);
};

/**
 * What an item's marker holds: a to-do's box, which the list's own mousedown ticks. Other kinds'
 * markers are drawn in CSS, in the same box; a toggle's arrow is its fold's.
 */
const markers = (node: Node, labels: ChecklistLabels): DOMOutputSpec[] =>
  node.attrs.kind === "task"
    ? [
        [
          "span",
          {
            "data-slot": "checklist-box",
            role: "checkbox",
            "aria-checked": String(!!node.attrs.checked),
            "aria-label": labels.checkbox,
            // Ticked from the keyboard on its line: focusable, but not a tab stop, as Tab stays in the text.
            tabindex: "-1",
            "aria-keyshortcuts": "Meta+Enter Control+Enter",
          },
        ],
      ]
    : [];

/**
 * This editor's other lists, read as items of a flat list: a to-do block, a toggle list's items, and
 * to-dos from elsewhere in every shape `isTaskItem` knows (a checkbox in the item's first line, Google Docs' `role="checkbox"`).
 */
const parseRules: TagParseRule[] = [
  {
    tag: "div[data-node=checklist_item]",
    contentElement: "[data-slot=checklist-text]",
    getAttrs: (dom): ListAttributes => ({ kind: "task", checked: dom.getAttribute("data-checked") === "true" }),
  },
  { tag: "ul[data-node=toggle_list] > li", priority: 60, getAttrs: (): ListAttributes => ({ kind: "toggle" }) },
  { tag: "li", priority: 60, getAttrs: (dom): ListAttributes | false => isTaskItem(dom) && { kind: "task", checked: isTaskChecked(dom) } },
  // Google Docs draws a to-do's box as an image.
  { tag: "img[aria-roledescription=checkbox]", priority: 70, ignore: true },
];

/**
 * prosemirror-flat-list's input rule, typed in a paragraph only. An item's line is a paragraph in
 * nested lists, so there a marker typed in a heading leaves it a heading (`> ` makes a toggle
 * heading); here too.
 */
function listInputRule(regexp: RegExp, getAttrs: ListAttributes | ListInputRuleAttributesGetter) {
  const handler = createListInputRuleHandler(getAttrs);
  return new InputRule(regexp, (state, match, start, end) =>
    state.doc.resolve(start).parent.type.name === "paragraph" ? handler(state, match, start, end) : null,
  );
}

/** Options for `defineFlatList`. */
export interface FlatListOptions {
  /** What typing makes a toggle: `> ` by default, or null for nothing, leaving `> ` to a quote. */
  toggleTrigger?: ">" | null;
  /** Words a to-do's box and a toggle's arrow have, for people who can't see them. */
  labels?: Partial<ChecklistLabels & ToggleLabels>;
}

/**
 * Lists with one `list` node per item, from prosemirror-flat-list: each item has a kind (bullet,
 * ordered, task or toggle) and holds any blocks, its first one its line and the rest nested under
 * it. Items of different kinds sit side by side, and any item nests under any other.
 *
 * `- `, `1. `, `[] ` and `> ` as you type, at the start of a line or an item (which turns that item
 * into the kind); Enter starts the next item, and on an empty one moves it out a level; Backspace at
 * an item's start makes it text, then moves it out, then joins it; Tab and Shift+Tab nest and
 * un-nest every selected item; ⌘⇧8 and ⌘⇧7; ⌘Enter ticks a to-do or folds a toggle.
 */
export function defineFlatList({ toggleTrigger = ">", labels }: FlatListOptions = {}) {
  const checkbox = { checkbox: labels?.checkbox ?? englishCheckbox };
  const spec = createListSpec();
  return union(
    defineNodes({
      list: {
        ...spec,
        parseDOM: [...parseRules, ...(spec.parseDOM ?? [])],
        toDOM: (node) => listToDOM({ node, getMarkers: (n) => markers(n, checkbox) }),
      },
    }),
    // Its mousedown ticks a to-do's box. Items are drawn by `toDOM`, with no node view of their
    // own, so a host that draws nodes itself (React) draws them too. Folding is this reader's own.
    definePlugin(createListEventPlugin()),
    defineFolding(labels),
    enter.handler(createSplitListCommand({ strict: true })),
    deleteBackward.handler(joinListUp),
    deleteBackward.handler(joinAfterList),
    indent.handler(indentList),
    outdent.handler(outdentList),
    defineKeymap({ "Mod-Shift-8": toggleList({ kind: "bullet" }), "Mod-Shift-7": toggleList({ kind: "ordered" }), "Mod-Enter": toggleChecked }),
    defineInputRule(() => [
      listInputRule(/^\s?[-+*]\s$/, { kind: "bullet" }),
      listInputRule(/^\s?(\d{1,9})\.\s$/, ({ match }) => {
        const order = Number(match[1]);
        return { kind: "ordered", order: order > 1 ? order : null };
      }),
      listInputRule(/^\s?\[([ xX]?)\]\s$/, ({ match }) => ({ kind: "task", checked: match[1] === "x" || match[1] === "X" })),
      ...(toggleTrigger ? [listInputRule(/^\s?>\s$/, { kind: "toggle" })] : []),
    ]),
    blockTypes.of(
      kindType("bullet", {
        id: "bulleted-list",
        title: "Bulleted list",
        description: "Create a simple bulleted list.",
        keywords: ["ul", "unordered"],
        icon: "bulletList",
        markdown: "-",
        keys: "Mod-Shift-8",
      }),
    ),
    blockTypes.of(
      kindType("ordered", {
        id: "numbered-list",
        title: "Numbered list",
        description: "Create a list with numbering.",
        keywords: ["ol", "ordered"],
        icon: "orderedList",
        markdown: "1.",
        keys: "Mod-Shift-7",
      }),
    ),
    blockTypes.of(
      kindType("task", {
        id: "to-do-list",
        title: "To-do list",
        description: "Track tasks with a to-do list.",
        keywords: ["todo", "checkbox", "task"],
        icon: "todoList",
        markdown: "[]",
      }),
    ),
    blockTypes.of(
      kindType("toggle", {
        id: "toggle-list",
        title: "Toggle list",
        description: "Toggles can hide and show content inside.",
        keywords: ["collapse", "expand", "fold"],
        icon: "toggleList",
        markdown: toggleTrigger ?? undefined,
      }),
    ),
  );
}

/** A kind of item as a block type, with what makes and finds it. */
const kindType = (kind: ListKind, type: Omit<BlockType, "group" | "node" | "attrs" | "turnInto" | "isActive">): BlockType => ({
  ...type,
  group: "list",
  node: "list",
  attrs: { kind },
  turnInto: turnInto(toggleList({ kind }), { into: "list", children: true }),
  isActive: (state) => listKindOf(state) === kind,
});
