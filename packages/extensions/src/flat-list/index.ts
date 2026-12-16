import { attrsReader, defineInputRule, defineKeymap, defineNodes, definePlugin, deleteBackward, enter, indent, outdent, union } from "@editor-components/core";
import { type BlockType, blockTypes, turnInto } from "../block-types";
import type { AttributeSpec, DOMOutputSpec, Node, TagParseRule } from "prosemirror-model";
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
import type { Command, EditorState } from "prosemirror-state";
import type { ChecklistLabels } from "../checklist";
import { defineFolding, type ToggleLabels } from "../toggle-list/fold";

// Folding is the same as a toggle list's, read and run from here too.
export { isFolded, type ToggleLabels, toggleFold, toggleFoldAt } from "../toggle-list/fold";
import { checkboxAttrs, checkboxImageRule, englishCheckbox, isTaskChecked, isTaskItem, todoShortcuts, toggleChecked } from "../utils/task";
import { listTypes } from "../utils/list-types";
import { blockOfFirstLine } from "../utils/first-line";
import { notionBlocks } from "../clipboard/notion-blocks";
import { notionToggles } from "../toggle-list/notion";

/** The kinds of item a flat list has: prosemirror-flat-list's own. */
export type ListKind = "bullet" | "ordered" | "task" | "toggle";

const listKind = (kind: string): ListKind | null => (kind === "bullet" || kind === "ordered" || kind === "task" || kind === "toggle" ? kind : null);

/** prosemirror-flat-list's attributes, with the types it gives them. */
const flatListAttrs = {
  kind: { default: "bullet", splittable: true, validate: "string" },
  order: { default: null, validate: "number|null" },
  checked: { default: false, validate: "boolean" },
  collapsed: { default: false, validate: "boolean" },
} as const satisfies Record<string, AttributeSpec & { splittable?: boolean }>;

/** A flat list item's `kind` (a `ListKind`), its `order` when it starts a numbering again, and a to-do's `checked`. */
export const flatListAttrsOf = attrsReader(flatListAttrs);

/**
 * Make the selected blocks items of this kind, turn the items they are into this kind, or, when
 * they already are, take them out of their list (⌘⇧8, ⌘⇧7).
 */
export const toggleList = ({ kind }: { kind: ListKind }): Command => withFlatList(createToggleListCommand({ kind }));
/** The kind of item whose first line holds the selection's start, or null outside a list. */
function listKindOf(state: EditorState): ListKind | null {
  const item = blockOfFirstLine(state.selection.$from);
  return item && isListNode(item) ? listKind(flatListAttrsOf(item).kind) : null;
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

/** Options for `defineFlatList`. */
export interface FlatListOptions {
  /** What typing makes a toggle: `> ` by default, or null for nothing, leaving `> ` to a quote. */
  toggleTrigger?: ">" | null;
  /** Words a to-do's box and a toggle's arrow have, for people who can't see them. */
  labels?: Partial<ChecklistLabels & ToggleLabels>;
}

/**
 * Lists with one `list` node per item, from prosemirror-flat-list: each item a bullet, ordered,
 * task or toggle, holding any blocks, its first one its line.
 */
export function defineFlatList({ toggleTrigger = ">", labels }: FlatListOptions = {}) {
  const checkbox = { checkbox: labels?.checkbox ?? englishCheckbox };
  const spec = createListSpec();
  return union(
    defineNodes({
      list: {
        ...spec,
        attrs: flatListAttrs,
        parseDOM: [...parseRules, ...(spec.parseDOM ?? [])],
        toDOM: (node) => listToDOM({ node, getMarkers: (n) => markers(n, checkbox), getAttributes: attributesOf }),
      },
    }),
    // Its mousedown ticks a to-do's box. Items are drawn by `toDOM`, with no node view of their
    // own, so a host that draws nodes itself (React) draws them too. Folding is this reader's own.
    definePlugin(createListEventPlugin()),
    defineFolding(labels),
    // A to-do holds the blocks under it, as in Notion.
    notionBlocks.of({
      type: "to_do",
      list: (ctx) => ctx.el("ul"),
      toHTML: (b, ctx) => {
        const attrs: Record<string, string> =
          ctx.text(b, "checked") === "Yes" ? { "data-list-kind": "task", "data-list-checked": "" } : { "data-list-kind": "task" };
        return [ctx.el("li", attrs, ctx.el("p", {}, ...ctx.words(b)), ...ctx.children(b))];
      },
    }),
    notionBlocks.of(notionToggles),
    enter.handler(createSplitListCommand({ strict: true })),
    deleteBackward.handler(joinListUp),
    deleteBackward.handler(joinAfterList(isListNode)),
    indent.handler(indentList),
    outdent.handler(outdentList),
    defineKeymap({ "Mod-Shift-8": toggleList({ kind: "bullet" }), "Mod-Shift-7": toggleList({ kind: "ordered" }) }),
    toggleChecked.keymap,
    todoShortcuts,
    defineInputRule(() => [
      listInputRule(/^\s?[-+*]\s$/, { kind: "bullet" }),
      listInputRule(/^\s?(\d{1,9})\.\s$/, ({ match }) => {
        const order = Number(match[1]);
        return { kind: "ordered", order: order > 1 ? order : null };
      }),
      listInputRule(/^\s?\[([ xX]?)\]\s$/, ({ match }) => ({ kind: "task", checked: match[1] === "x" || match[1] === "X" })),
      ...(toggleTrigger ? [listInputRule(/^\s?>\s$/, { kind: "toggle" })] : []),
    ]),
    blockTypes.of(kindType("bullet", listTypes.bullet)),
    blockTypes.of(kindType("ordered", listTypes.ordered)),
    blockTypes.of(kindType("task", listTypes.task)),
    blockTypes.of(kindType("toggle", { ...listTypes.toggle, markdown: toggleTrigger ?? undefined })),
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
