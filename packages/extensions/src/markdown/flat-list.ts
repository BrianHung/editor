import { markdownRules, type MarkdownItPlugin, type MarkdownSerializerState, type StateCore, type Token, writeContainer } from "@editor-components/markdown";
import { type Node, Schema } from "prosemirror-model";
import { toggles } from "./toggle-list";
import { flatListAttrsOf } from "@editor-components/extensions/flat-list";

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
export const defineFlatListMarkdown = () =>
  markdownRules.of({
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
