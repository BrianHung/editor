import { type Command, deleteBackward, enter, indent, inputRule, keymap, nodeSpecs, outdent, plugins, union } from "@editor-components/core";
import { type BlockType, blockType, turnInto } from "../block-types";
import type { DOMOutputSpec, Node, TagParseRule } from "prosemirror-model";
import {
  createListEventPlugin,
  createListInputRuleHandler,
  createListSpec,
  createSplitListCommand,
  createToggleListCommand,
  createWrapInListCommand,
  defaultAttributesGetter,
  isListNode,
  joinListUp,
  type ListAttributes,
  type ListInputRuleAttributesGetter,
  listToDOM,
  parseInteger,
} from "prosemirror-flat-list";
import { joinAfterList } from "../utils/list";
import { indentList, outdentList, withFlatList } from "./commands";
import { InputRule } from "prosemirror-inputrules";
import type { EditorState } from "prosemirror-state";
import type { ChecklistLabels } from "../checklist";
import type { ToggleLabels } from "../toggle-list/fold";
import { folding } from "../toggle-list/fold-plugin";
import { flatListMarkdown } from "./markdown";

// Folding is the same as a toggle list's, read and run from here too.
export { isFolded, type ToggleLabels, toggleFold, toggleFoldAt } from "../toggle-list/fold";
import { checkboxAttrs, checkboxImageRule, englishCheckbox, isTaskChecked, isTaskItem, todoShortcuts, toggleChecked } from "../utils/task";
import { listTypes } from "../utils/list-types";
import { blockOfFirstLine } from "../utils/first-line";
import { flatListAttrs, flatListAttrsOf } from "./attrs";
import { keepingPlainItems, splitPlainLine } from "./plain";

export { flatListAttrsOf } from "./attrs";

/** The kinds of list a command makes: prosemirror-flat-list's own, each with its marker. */
export type ListKind = "bullet" | "ordered" | "task" | "toggle";

/**
 * The kinds of item a flat list holds: a list's, and `"plain"`, a block with blocks under it and no
 * marker, which Shift+Tab leaves when a block leaves an item taking the blocks after it. No command
 * makes one, as no list is plain.
 */
export type ItemKind = ListKind | "plain";

const kinds: readonly string[] = ["bullet", "ordered", "task", "toggle"] satisfies ListKind[];
const isListKind = (kind: string): kind is ListKind => kinds.includes(kind);

/**
 * Make the selected blocks items of this kind, turn the items they are into this kind, or, when
 * they already are, take them out of their list (⌘⇧8, ⌘⇧7).
 */
export const toggleList = ({ kind }: { kind: ListKind }): Command => withFlatList(createToggleListCommand({ kind }));
/** The kind of item whose first line holds the selection's start, or null outside a list. */
function listKindOf(state: EditorState): ListKind | null {
  const item = blockOfFirstLine(state.selection.$from);
  const kind = item && isListNode(item) ? flatListAttrsOf(item).kind : null;
  return kind && isListKind(kind) ? kind : null;
}

/**
 * What an item's marker holds: a to-do's box, which the list's own mousedown ticks. Other kinds'
 * markers are drawn in CSS, in the same box; a toggle's arrow is its fold's.
 */
const markers = (node: Node, labels: ChecklistLabels): DOMOutputSpec[] =>
  flatListAttrsOf(node).kind === "task" ? [["span", checkboxAttrs(flatListAttrsOf(node).checked, labels.checkbox)]] : [];

/**
 * This editor's other lists, read as items of a flat list: a to-do block, a toggle list's items, and
 * to-dos from elsewhere in every shape `isTaskItem` knows (a checkbox in the item's first line, Google Docs' `role="checkbox"`).
 */
const parseRules: TagParseRule[] = [
  {
    tag: "div[data-node=checklist_item]",
    contentElement: (dom) => dom.querySelector("[data-slot=checklist-text]") ?? dom,
    getAttrs: (dom): ListAttributes => ({ kind: "task", checked: dom.getAttribute("data-checked") === "true" }),
  },
  {
    tag: "ul[data-node=toggle_list] > li",
    priority: 60,
    getAttrs: (): ListAttributes => ({ kind: "toggle" }),
  },
  { tag: "li", priority: 60, getAttrs: (dom): ListAttributes | false => isTaskItem(dom) && { kind: "task", checked: isTaskChecked(dom) } },
  checkboxImageRule,
  {
    tag: "div[data-list]",
    getAttrs: (dom) => ({
      kind: dom.getAttribute("data-list-kind") || dom.getAttribute("data-list") || "bullet",
      order: parseInteger(dom.getAttribute("data-list-order")),
      checked: dom.hasAttribute("data-list-checked"),
    }),
  },
];

/**
 * An item's attributes in the DOM, as prosemirror-flat-list writes them. An item whose first block
 * is a list has no `data-list-kind`, as it draws no marker, so its kind goes in `data-list`: without
 * either, its HTML would read back as a plain block, the list in it taking its place.
 */
function attributesOf(node: Node) {
  const attrs = defaultAttributesGetter(node);
  return attrs["data-list-kind"] ? attrs : { ...attrs, "data-list": flatListAttrsOf(node).kind };
}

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

/** Options for `flatList`. */
export interface FlatListOptions {
  /** What typing makes a toggle: `> ` by default, or null for nothing, leaving `> ` to a quote. */
  toggleTrigger?: ">" | null | undefined;
  /** Words a to-do's box and a toggle's arrow have, for people who can't see them. */
  labels?: Partial<ChecklistLabels & ToggleLabels> | undefined;
}

/**
 * Lists with one `list` node per item, from prosemirror-flat-list: each item a bullet, ordered,
 * task or toggle, holding any blocks, its first one its line.
 */
export function flatList({ toggleTrigger = ">", labels }: FlatListOptions = {}) {
  const checkbox = { checkbox: labels?.checkbox ?? englishCheckbox };
  const spec = createListSpec();
  return union(
    nodeSpecs.of({
      list: {
        ...spec,
        attrs: flatListAttrs,
        parseDOM: [...parseRules, ...(spec.parseDOM ?? [])],
        toDOM: (node) => listToDOM({ node, getMarkers: (n) => markers(n, checkbox), getAttributes: attributesOf }),
      },
    }),
    // Its mousedown ticks a to-do's box. Items are drawn by `toDOM`, with no node view of their
    // own, so a host that draws nodes itself (React) draws them too. Folding is this reader's own.
    plugins.of(createListEventPlugin()),
    folding(labels),
    enter.handler(splitPlainLine),
    enter.handler(keepingPlainItems(createSplitListCommand({ strict: true }))),
    deleteBackward.handler(keepingPlainItems(joinListUp)),
    deleteBackward.handler(keepingPlainItems(joinAfterList(isListNode))),
    indent.handler(indentList),
    outdent.handler(outdentList),
    keymap.of({ "Mod-Shift-8": toggleList({ kind: "bullet" }), "Mod-Shift-7": toggleList({ kind: "ordered" }) }),
    toggleChecked.keymap,
    todoShortcuts,
    inputRule.of(() => [
      listInputRule(/^\s?[-+*]\s$/, { kind: "bullet" }),
      listInputRule(/^\s?(\d{1,9})\.\s$/, ({ match }) => {
        const order = Number(match[1]);
        return { kind: "ordered", order: order > 1 ? order : null };
      }),
      listInputRule(/^\s?\[([ xX]?)\]\s$/, ({ match }) => ({ kind: "task", checked: match[1] === "x" || match[1] === "X" })),
      ...(toggleTrigger ? [listInputRule(/^\s?>\s$/, { kind: "toggle" })] : []),
    ]),
    blockType.of(kindType("bullet", listTypes.bullet)),
    blockType.of(kindType("ordered", listTypes.ordered)),
    blockType.of(kindType("task", listTypes.task)),
    blockType.of(kindType("toggle", { ...listTypes.toggle, markdown: toggleTrigger ?? undefined })),
    flatList.markdown,
  );
}

/** A kind of item as a block type, with what makes and finds it. */
const kindType = (kind: ListKind, type: Omit<BlockType, "group" | "node" | "attrs" | "turnInto" | "isActive">): BlockType => ({
  ...type,
  group: "list",
  node: "list",
  attrs: { kind },
  // Never toggled off: an item this kind already stays one.
  turnInto: turnInto(withFlatList(createWrapInListCommand<ListAttributes>({ kind })), { into: "list", children: true }),
  isActive: (state) => listKindOf(state) === kind,
});

/** A flat list's items as Markdown's lists, toggles in a `:::toggle` container. */
flatList.markdown = flatListMarkdown;
