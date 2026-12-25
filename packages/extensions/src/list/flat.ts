import { type NodeSpec, type DOMOutputSpec, type Node, type TagParseRule, Schema } from "prosemirror-model";
import {
  Command,
  deleteBackward,
  enter,
  indent,
  inputRule,
  nodeParts,
  isDOMNode,
  nodeSpecs,
  outdent,
  plugin,
  Prec,
  changedRanges,
  type Extension,
} from "@editor-components/core";
import { type BlockType, blockType } from "../blocks/types";
import { turnInto } from "../blocks/turn-into";
import {
  createListEventPlugin,
  createListInputRuleHandler,
  createListSpec,
  createSplitListCommand,
  createWrapInListCommand,
  defaultAttributesGetter,
  isListNode,
  joinListUp,
  type ListAttributes,
  type ListInputRuleAttributesGetter,
  listToDOM,
  parseInteger,
  createDedentListCommand,
  createIndentListCommand,
  createToggleListCommand,
} from "prosemirror-flat-list";
import { flatListAttrs, flatListAttrsOf, joinAfterList, listTypes } from "./shared";
import { InputRule } from "prosemirror-inputrules";
import { type EditorState, TextSelection, type Transaction } from "prosemirror-state";
import { folding, isFolded } from "./fold";
import { checkboxAttrs, checkboxImageRule, checkboxName, isTaskChecked, isTaskItem, namedBoxes, todoShortcuts, toggleChecked } from "./task";
import { blockOfFirstLine, lineOf } from "../utils/structure";
import {
  markdownRule,
  type MarkdownItPlugin,
  type MarkdownSerializerState,
  type StateCore,
  type Token,
  writeContainer,
} from "@editor-components/markdown/rules";
import { toggles } from "../utils/markdown";
import { splitBlock } from "prosemirror-commands";
import { liftTarget } from "prosemirror-transform";

/*
 * A plain item is a block with blocks under it, and no marker: its line is drawn where the blocks
 * beside it are, and its body indented under it, as a page's text block holds its children. Shift+Tab
 * makes one, when a block leaves an item taking the blocks after it.
 */

/** Whether `node` is a flat list's plain item. */
const isPlainItem = (node: Node | null | undefined): node is Node => !!node && isListNode(node) && flatListAttrsOf(node).kind === "plain";

/**
 * `tr` with each plain item its edit left holding only its line lifted out of its list, as such an
 * item is only that line. The commands that can leave one (Shift+Tab taking a body's last block out,
 * a join of its body into the line) dispatch through this, so the tidying is part of their step. One
 * that another peer's merge leaves is valid content, drawn and written as its line alone.
 */
function unwrapBare(tr: Transaction): Transaction {
  const bare = new Set<number>();
  for (const { from, to } of changedRanges([tr]))
    tr.doc.nodesBetween(Math.max(0, from - 1), Math.min(tr.doc.content.size, to + 1), (node, pos) => {
      if (isPlainItem(node) && node.childCount === 1) bare.add(pos);
      return !node.isTextblock;
    });
  // The deepest first, so an outer one's position holds while an inner one is lifted.
  for (const pos of [...bare].sort((a, b) => b - a)) {
    const node = tr.doc.nodeAt(pos);
    const range = node && tr.doc.resolve(pos + 1).blockRange(tr.doc.resolve(pos + node.nodeSize - 1));
    const target = range && liftTarget(range);
    if (range && target != null) tr.lift(range, target);
  }
  return tr;
}

/** `command`, its edit dispatched with the plain items it leaves bare unwrapped (`unwrapBare`). */
const keepingPlainItems =
  (command: Command): Command =>
  (state, dispatch, view) =>
    command(state, dispatch && ((tr) => dispatch(unwrapBare(tr))), view);

/**
 * Enter in a plain item's line, over blocks under it, splits the line as a paragraph's: what is
 * after the caret starts the first block under it, as a text block with children does,
 * rather than a new item taking the blocks away.
 */
const splitPlainLine: Command = (state, dispatch, view) => {
  const { $from } = state.selection;
  const item = $from.depth > 1 ? $from.node(-1) : null;
  if (!isPlainItem(item) || item.childCount < 2 || $from.index(-1) !== 0 || !$from.parent.isTextblock || $from.parentOffset === 0) return false;
  return splitBlock(state, dispatch, view);
};

/** `command` in an editor with `flatList`'s `list`, and false in one without, where prosemirror-flat-list's own throw. */
const withFlatList =
  (command: Command): Command =>
  (state, dispatch, view) =>
    !!state.schema.nodes.list && command(state, dispatch, view);

/**
 * Where the selection ends, as Tab and Shift+Tab take it: past the blocks under an item whose line it
 * ends on, so the item moves with them as a nested list's does, and past a folded toggle's hidden
 * body wherever in it the selection ends.
 */
function selectedTo(state: EditorState): number | undefined {
  const { $to } = state.selection;
  for (let depth = $to.depth; depth > 0; depth--)
    if (isListNode($to.node(depth))) return $to.index(depth) === 0 || isFolded(state, $to.before(depth)) ? $to.end(depth) - 1 : undefined;
  return undefined;
}

/** Whether `item`'s block at `index` can take the blocks after it as its own, as a quote can. */
function holdsRest(item: Node, index: number): boolean {
  const block = item.child(index);
  return block.canReplace(block.childCount, block.childCount, item.content, index + 1, item.childCount);
}

/**
 * Shift+Tab on blocks in an item's body, with blocks after them the last can't hold (a paragraph
 * can't hold a paragraph): the item splits before the selection, so its first block becomes the
 * line of a plain item beside the one it left, and the blocks after it nest under it, as
 * an outdented block takes them. The line stays what it was, with no marker: never a bullet or a toggle
 * it wasn't, for the blocks it took.
 */
function splitOut(state: EditorState): Transaction | null {
  const { $from, $to } = state.selection;
  let depth = $from.depth;
  while (depth > 0 && !isListNode($from.node(depth))) depth--;
  const item = $from.node(depth);
  const index = $from.index(depth);
  // Only within one item's body, its line not selected, its body in sight, and blocks after the selection.
  if (depth === 0 || index === 0 || $to.depth < depth || $to.before(depth) !== $from.before(depth)) return null;
  const last = $to.index(depth);
  if (last >= item.childCount - 1 || isFolded(state, $from.before(depth)) || holdsRest(item, last)) return null;
  return state.tr.split($from.posAtIndex(index, depth), 1, [{ type: item.type, attrs: { kind: "plain" } }]);
}

/**
 * Backspace at the start of a block in an item's body with blocks after it: the block leaves the
 * item as Shift+Tab has it leave (`splitOut`), a line of its own with the blocks after it under it,
 * rather than joining the item's line. Backspace first lifts, then joins.
 */
const liftBodyBlock: Command = (state, dispatch) => {
  const $cursor = state.selection instanceof TextSelection ? state.selection.$cursor : null;
  if (!$cursor || $cursor.parentOffset > 0) return false;
  const split = splitOut(state);
  if (!split) return false;
  dispatch?.(unwrapBare(split).scrollIntoView());
  return true;
};

/** Strict nesting, over the items `selectedTo` reaches. */
function strictTo(state: EditorState): { strict: true; to?: number } {
  const to = selectedTo(state);
  return to === undefined ? { strict: true } : { strict: true, to };
}

/**
 * Nest the selected items one level deeper, under the item before them (Tab). Strict, as a page of
 * blocks has it: an item is never more than one level under the line above.
 */
const indentList: Command = withFlatList(keepingPlainItems((state, dispatch, view) => createIndentListCommand(strictTo(state))(state, dispatch, view)));
const dedent: Command = (state, dispatch, view) => createDedentListCommand(strictTo(state))(state, dispatch, view);
/**
 * @internal Move the selected items one level out (Shift+Tab). An item at the top declines, leaving the key to
 * what is bound after it (`blockKeys` keeps focus in the editor): it leaves its list by Backspace,
 * or by Enter when empty. A plain item left with only its line is that line.
 */
export const outdentList: Command = withFlatList((state, dispatch, view) => {
  const { $from, $to } = state.selection;
  let depth = $from.depth;
  while (depth > 0 && !isListNode($from.node(depth))) depth--;
  // At the top of its lists, in the page or in a quote, callout or cell.
  if (depth > 0 && !isListNode($from.node(depth - 1)) && $from.index(depth) === 0) return false;
  const split = splitOut(state);
  if (split) {
    dispatch?.(unwrapBare(split).scrollIntoView());
    return true;
  }
  // prosemirror-flat-list's dedent moves the blocks after the selection's into a list of their own,
  // which a node of fixed parts (a code figure's caption) can't hold: there, nothing moves out.
  const range = $from.blockRange($to);
  const list = state.schema.nodes.list;
  if (!range || !list || (!isListNode(range.parent) && !range.parent.canReplaceWith(range.startIndex, range.endIndex, list))) return false;
  let tr: Transaction | undefined;
  if (!dedent(state, (made) => (tr = made), view)) return false;
  if (tr) dispatch?.(unwrapBare(tr));
  return true;
});

/** The kinds of list a command makes: prosemirror-flat-list's own, each with its marker. */
export type ListKind = "bullet" | "ordered" | "task" | "toggle";

/**
 * The kinds of item a flat list holds: a list's, and `"plain"`, a block with blocks under it and no
 * marker, which Shift+Tab leaves when a block leaves an item taking the blocks after it. No command
 * makes one, as no list is plain.
 */
export type ItemKind = ListKind | "plain";

/** The keys each kind's toggle has by default. */
const TOGGLE_KEYS: Record<ListKind, readonly string[]> = { bullet: ["Mod-Shift-8"], ordered: ["Mod-Shift-7"], task: [], toggle: [] };

/** Each kind's toggle, made once, so its keys can be moved. */
const kindToggles = new Map<ListKind, Command.Named>();

/**
 * Make the selected blocks items of this kind, turn the items they are into this kind, or, when
 * they already are, take them out of their list (⌘⇧8, ⌘⇧7).
 */
function toggleFlatList({ kind }: { kind: ListKind }): Command.Named {
  let toggle = kindToggles.get(kind);
  if (!toggle) {
    const fallback = withFlatList(createToggleListCommand({ kind }));
    toggle = Command.define({ name: `toggle${kind[0]?.toUpperCase()}${kind.slice(1)}List`, keys: TOGGLE_KEYS[kind], prec: Prec.default, fallback });
    kindToggles.set(kind, toggle);
  }
  return toggle;
}

/** Whether `node` is a flat list's item with a marker, which Markdown writes in a list: not a plain item. */
const isItem = (node: Node | null | undefined): node is Node => !!node?.type.isInGroup("flatList") && flatListAttrsOf(node).kind !== "plain";

/**
 * Which items Markdown writes as one list: numbered items together, toggles together (in a
 * container), and bullets with to-dos, which share `- `.
 */
const runOf = (node: Node) => {
  const { kind } = flatListAttrsOf(node);
  return kind === "ordered" || kind === "toggle" ? kind : "bullet";
};

/**
 * Whether the block at `index` isn't a later item of a run: an item of a new kind, a number that
 * starts again, or not an item at all.
 */
function startsRun(parent: Node, index: number): boolean {
  const node = parent.child(index);
  const before = parent.maybeChild(index - 1);
  return !isItem(node) || !isItem(before) || runOf(before) !== runOf(node) || (runOf(node) === "ordered" && flatListAttrsOf(node).order !== null);
}

/** The run of items that starts at `index` in `parent`. */
function run(parent: Node, index: number): Node[] {
  const items = [parent.child(index)];
  for (let i = index + 1; i < parent.childCount && !startsRun(parent, i); i++) items.push(parent.child(i));
  return items;
}

/**
 * The delimiter of the numbered run at `index`: `.`, or `)` after a numbered run that it follows
 * straight on from, as two lists only part in Markdown when their delimiters differ.
 */
function delimiterAt(parent: Node, index: number): "." | ")" {
  let runs = 0;
  for (let i = index - 1; i >= 0 && isItem(parent.child(i)) && runOf(parent.child(i)) === "ordered"; i--) if (startsRun(parent, i)) runs++;
  return runs % 2 ? ")" : ".";
}

/** The markers of the run at `index` in `parent`, by item, and how far its items' blocks are indented under them. */
function markersOf(parent: Node, index: number, items: readonly Node[]): { marker: (i: number) => string; indent: number } {
  const first = items[0];
  if (first && flatListAttrsOf(first).kind === "ordered") {
    const start = flatListAttrsOf(first).order ?? 1;
    const width = String(start + items.length - 1).length;
    const delimiter = delimiterAt(parent, index);
    return { marker: (i) => `${String(start + i).padStart(width, " ")}${delimiter} `, indent: width + 2 };
  }
  const marker = (i: number) => {
    const item = items[i];
    return item && flatListAttrsOf(item).kind === "task" ? `- [${flatListAttrsOf(item).checked ? "x" : " "}] ` : "- ";
  };
  return { marker, indent: 2 };
}

/**
 * Whether an item is one line of text with only tight items under it, so its run is written tight.
 * A numbered run under it from other than 1, or one starting with an empty item, can't interrupt its
 * line in Markdown, so needs a blank line.
 */
function isTight(item: Node): boolean {
  if (item.firstChild?.type.name !== "paragraph") return false;
  for (let i = 1; i < item.childCount; i++) {
    const child = item.child(i);
    if (!isItem(child) || runOf(child) === "toggle" || !isTight(child)) return false;
    if (i === 1 && child.firstChild?.content.size === 0) return false;
    if (i === 1 && runOf(child) === "ordered" && (flatListAttrsOf(child).order ?? 1) !== 1) return false;
  }
  return true;
}

/** A tight run, line by line: each item's marker and line `indent` in, then the runs under it. */
function writeLines(state: MarkdownSerializerState, parent: Node, index: number, items: readonly Node[], indent: string) {
  const { marker, indent: width } = markersOf(parent, index, items);
  items.forEach((item, i) => {
    // The first line of a run at the top goes where the block before it left off (a quote's `> `).
    if (i > 0 || indent) state.ensureNewLine();
    state.write(indent + marker(i));
    state.renderInline(item.child(0));
    for (let k = 1; k < item.childCount; ) {
      const nested = run(item, k);
      writeLines(state, item, k, nested, indent + " ".repeat(width));
      k += nested.length;
    }
  });
}

/**
 * Write `items` as one list. A tight run is a line per item; otherwise each item is a block, its
 * blocks indented under its marker by `wrapBlock`, with a blank line between items.
 */
function writeRun(state: MarkdownSerializerState, parent: Node, index: number, items: readonly Node[]) {
  const last = items[items.length - 1];
  if (!last) return;
  if (items.every(isTight)) {
    writeLines(state, parent, index, items, "");
    state.closeBlock(last);
    return;
  }
  const { marker, indent } = markersOf(parent, index, items);
  items.forEach((item, i) => {
    state.wrapBlock(" ".repeat(indent), marker(i), item, () => {
      // A to-do's box is read only before text: a first block of another kind goes under it.
      if (flatListAttrsOf(item).kind === "task" && item.firstChild?.type.name !== "paragraph") state.closeBlock(item);
      state.renderContent(item);
    });
  });
}

/**
 * A markdown-it core rule that puts each item's kind, order and tick on its own token, dropping the
 * list and toggle-container tokens around it.
 */
function readItems(state: StateCore) {
  const schema: unknown = state.env.schema;
  if (!(schema instanceof Schema) || !schema.nodes.list?.isInGroup("flatList")) return;
  const { tokens } = state;
  // The wrappers around the token being read, innermost last, with how many items each has had.
  // `toggles` has already taken a toggle container's own list away, so its items are its children.
  const open: { kind: "bullet" | "ordered" | "toggle"; start: number; seen: number; restarts: boolean }[] = [];
  const out: Token[] = [];
  // Where the output stood when a numbered list last closed: a list opening there follows it
  // straight on, so its first item starts the numbers again, even from 1.
  let afterOrdered = -1;
  for (let i = 0, token: Token | undefined; (token = tokens[i]); i++) {
    const type = token.type;
    if (type === "bullet_list_open" || type === "ordered_list_open" || type === "container_toggle_open") {
      const kind = type === "ordered_list_open" ? "ordered" : type === "container_toggle_open" ? "toggle" : "bullet";
      open.push({ kind, start: Number(token.attrGet("start") ?? 1), seen: 0, restarts: afterOrdered === out.length });
      continue;
    }
    if (type === "bullet_list_close" || type === "ordered_list_close" || type === "container_toggle_close") {
      open.pop();
      if (type === "ordered_list_close") afterOrdered = out.length;
      continue;
    }
    const wrapper = open.at(-1);
    if (type === "list_item_open") {
      // Markdown's core rules mark a task item (`- [ ] `) on this token.
      const task = token.attrGet("task");
      const kind = wrapper?.kind === "toggle" ? "toggle" : task ? "task" : (wrapper?.kind ?? "bullet");
      token.attrSet("kind", kind);
      if (task === "checked") token.attrSet("checked", "true");
      if (kind === "ordered" && wrapper && wrapper.seen === 0 && (wrapper.start !== 1 || wrapper.restarts)) token.attrSet("order", String(wrapper.start));
      if (wrapper) wrapper.seen++;
      // A box alone on its line with blocks under it is the to-do of those blocks (as one is written
      // whose first block isn't text), not of an empty line.
      const [open, inline, close, next] = tokens.slice(i + 1, i + 5);
      if (
        task &&
        open?.type === "paragraph_open" &&
        inline?.type === "inline" &&
        !inline.children?.length &&
        close?.type === "paragraph_close" &&
        next?.type !== "list_item_close"
      ) {
        out.push(token);
        i += 3;
        continue;
      }
    }
    out.push(token);
  }
  state.tokens = out;
}

const flatItems: MarkdownItPlugin = (md) => {
  md.core.ruler.push("flat_list_items", readItems);
};

/**
 * A flat list's items as Markdown's lists: bullets as `- `, numbers from their run's first (`3. `),
 * to-dos as GitHub's `- [ ] `, and toggles as `- ` items in a `:::toggle` container. Each run of
 * items of one kind is one list, numbers that start again a list of their own (`1) `, as Markdown
 * parts two lists by their delimiters), and what is nested under an item is indented under it. A
 * plain item is its blocks, its line and those under it one after another.
 */
const flatListMarkdown = markdownRule.of({
  containers: { list: (node) => runOf(node) === "toggle" },
  nodes: {
    list: (state, node, parent, index) => {
      // A plain item's blocks, one after another, as Markdown nests blocks only under a marker.
      if (!isItem(node)) return state.renderContent(node);
      // A later item of a run: written with the first.
      if (!startsRun(parent, index)) return;
      const items = run(parent, index);
      if (runOf(node) === "toggle") writeContainer(state, node, "toggle", {}, (inner) => writeRun(inner, parent, index, items));
      else writeRun(state, parent, index, items);
    },
  },
  tokens: {
    list_item: {
      block: "list",
      getAttrs: (token) => ({
        kind: token.attrGet("kind") ?? "bullet",
        checked: token.attrGet("checked") === "true",
        order: token.attrGet("order") === null ? null : Number(token.attrGet("order")),
      }),
    },
  },
  plugins: [toggles, flatItems],
});

const kinds: readonly string[] = ["bullet", "ordered", "task", "toggle"] satisfies ListKind[];

const isListKind = (kind: string): kind is ListKind => kinds.includes(kind);

/** The kind of item whose first line holds the selection's start, or null outside a list. */
function listKindOf(state: EditorState): ListKind | null {
  const item = blockOfFirstLine(lineOf(state.selection));
  const kind = item && isListNode(item) ? flatListAttrsOf(item).kind : null;
  return kind && isListKind(kind) ? kind : null;
}

/**
 * What an item's marker holds: a to-do's box, which the list's own mousedown ticks. Other kinds'
 * markers are drawn in CSS, in the same box; a toggle's arrow is its fold's.
 */
const markers = (node: Node): DOMOutputSpec[] =>
  flatListAttrsOf(node).kind === "task" ? [["span", checkboxAttrs(flatListAttrsOf(node).checked, checkboxName)]] : [];

/**
 * This editor's other lists, read as items of a flat list: a to-do block, a toggle list's items, and
 * to-dos from elsewhere in every shape `isTaskItem` knows (a checkbox in the item's first line, a `role="checkbox"` element).
 */
const parseRules: TagParseRule[] = [
  {
    tag: "div[data-node=checklist-item]",
    contentElement: (dom) => dom.querySelector("[data-slot=checklist-text]") ?? dom,
    getAttrs: (dom): ListAttributes => ({ kind: "task", checked: dom.getAttribute("data-checked") === "true" }),
  },
  {
    tag: "ul[data-node=toggle-list] > li",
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
}

/**
 * Lists with one `list` node per item, from prosemirror-flat-list: each item a bullet, ordered,
 * task or toggle, holding any blocks, its first one its line.
 */
const spec = createListSpec();

/** The kinds whose marker is drawn: a toggle's is its arrow (folding's), and a plain item has none. */
const MARKED = new Set(["bullet", "ordered", "task"]);

/**
 * An item's DOM named, `[data-node=list]`, with its parts named (`list-marker`, `list-content`) and its marker's needs written
 * on it, by the editor rather than a stylesheet: never selected with the text, and out of the page
 * for a kind that draws none.
 */
function markerStyled(spec: DOMOutputSpec, kind: string | null | undefined): DOMOutputSpec {
  if (!isArraySpec(spec)) return spec;
  const style = MARKED.has(kind ?? "") ? "user-select: none" : "user-select: none; display: none";
  const [tag, ...children] = spec;
  return [
    tag,
    ...children.map((child) =>
      isAttrs(child)
        ? { ...child, "data-node": "list" }
        : isPartSpec(child, "list-marker")
          ? [child[0], { ...child[1], "data-slot": "list-marker", style }, ...child.slice(2)]
          : isPartSpec(child, "list-content")
            ? [child[0], { ...child[1], "data-slot": "list-content" }, ...child.slice(2)]
            : child,
    ),
  ];
}

/** A DOM spec's attributes, the object after its tag. */
const isAttrs = (child: unknown): child is Readonly<Record<string, unknown>> =>
  typeof child === "object" && child !== null && !Array.isArray(child) && !isDOMNode(child);

const isArraySpec = (spec: DOMOutputSpec): spec is readonly [string, ...unknown[]] => Array.isArray(spec);

/** One of prosemirror-flat-list's elements, by its class: `["div", { class: "list-marker …" }, …]`. */
const isPartSpec = (child: unknown, name: string): child is readonly [string, Readonly<Record<string, string>>, ...unknown[]] => {
  if (!Array.isArray(child)) return false;
  const attrs: unknown = child[1];
  return typeof attrs === "object" && attrs !== null && "class" in attrs && typeof attrs.class === "string" && attrs.class.split(" ").includes(name);
};

// One object for every call, so adding the feature twice adds one spec.
const flatListSpecs = {
  list: {
    ...spec,
    attrs: flatListAttrs,
    parseDOM: [...parseRules, ...(spec.parseDOM ?? [])],
    toDOM: (node) => markerStyled(listToDOM({ node, getMarkers: markers, getAttributes: attributesOf }), flatListAttrsOf(node).kind),
  },
} satisfies Record<string, NodeSpec>;

export function flatList({ toggleTrigger = ">" }: FlatListOptions = {}): Extension {
  return [
    nodeSpecs.of(flatListSpecs),
    // Its mousedown ticks a to-do's box. Items are drawn by `toDOM`, with no node view of their
    // own, so a host that draws nodes itself (React) draws them too. Folding is this reader's own.
    plugin.of(createListEventPlugin()),
    folding,
    namedBoxes("list"),
    nodeParts("list", ["list-marker", "list-content"]),
    enter.handler.of(splitPlainLine),
    enter.handler.of(keepingPlainItems(createSplitListCommand({ strict: true }))),
    deleteBackward.handler.of(liftBodyBlock),
    deleteBackward.handler.of(keepingPlainItems(joinListUp)),
    deleteBackward.handler.of(keepingPlainItems(joinAfterList(isListNode))),
    indent.handler.of(indentList),
    outdent.handler.of(outdentList),
    toggleFlatList({ kind: "bullet" }).keyBinding,
    toggleFlatList({ kind: "ordered" }).keyBinding,
    toggleChecked.keyBinding,
    todoShortcuts,
    inputRule.compute([], () => [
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
  ];
}

/** A kind of item as a block type, with what makes and finds it. */
const kindType = (kind: ListKind, type: Omit<BlockType, "group" | "node" | "attrs" | "turnInto" | "isActive">): BlockType => ({
  ...type,
  group: "list",
  node: "list",
  attrs: { kind },
  command: toggleFlatList({ kind }),
  // Never toggled off: an item this kind already stays one.
  turnInto: turnInto(withFlatList(createWrapInListCommand<ListAttributes>({ kind })), { into: "list", children: true }),
  active: (state) => listKindOf(state) === kind,
});

/**
 * Make the selected blocks items of `kind`, turn the items they are into that kind, or, when they
 * already are, take them out of their list: ⌘⇧8 and ⌘⇧7 for bulleted and numbered. The same named
 * command for a kind each time, so `flatList.toggle({ kind: "task" }).keys(["Mod-Alt-4"])` binds one.
 */
flatList.toggle = toggleFlatList;

/** A flat list's items as Markdown's lists, toggles in a `:::toggle` container. */
flatList.markdown = flatListMarkdown;

/** A flat list item's `kind` (an `ItemKind`), its `order` when it starts a numbering again, and a to-do's `checked`. */
flatList.attrsOf = flatListAttrsOf;
