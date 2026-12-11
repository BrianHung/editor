import {
  defineMarkdown,
  type MarkdownItPlugin,
  type MarkdownSerializer,
  type MarkdownSerializerState,
  renderToString,
  type StateCore,
  type Token,
  writeContainer,
} from "@editor-components/markdown";
import { type Node, Schema } from "prosemirror-model";
import { toggles } from "./toggle-list";

/** Whether `node` is a flat list's item. */
const isItem = (node: Node | null | undefined): node is Node => !!node?.type.isInGroup("flatList");

/**
 * Which items Markdown writes as one list: numbered items together, toggles together (in a
 * container), and bullets with to-dos, which share `- `.
 */
const runOf = (node: Node) => (node.attrs.kind === "ordered" ? "ordered" : node.attrs.kind === "toggle" ? "toggle" : "bullet");

/** The run of items that starts at `index` in `parent`. */
function run(parent: Node, index: number): Node[] {
  const first = parent.child(index);
  const items = [first];
  for (let i = index + 1; i < parent.childCount; i++) {
    const next = parent.child(i);
    if (!isItem(next) || runOf(next) !== runOf(first)) break;
    items.push(next);
  }
  return items;
}

/** An item's blocks: its first line, then what is nested under it, items from the next line on. */
function writeBody(state: MarkdownSerializerState, item: Node) {
  item.forEach((child, _, i) => {
    if (i === 0 && child.type.name === "paragraph" && isItem(item.maybeChild(1))) {
      state.renderInline(child);
      state.ensureNewLine();
    } else state.render(child, item, i);
  });
}

/**
 * Write `items` as one list: each its marker, then its blocks, written apart and indented by `indent`
 * under the marker. Items follow one another on the next line.
 */
function writeItems(state: MarkdownSerializerState, serializer: MarkdownSerializer, items: readonly Node[], marker: (i: number) => string, indent: number) {
  items.forEach((item, i) => {
    const body = renderToString(state, serializer, item, (inner) => writeBody(inner, item));
    state.write(marker(i));
    state.text(body.replace(/\n(?=.)/g, `\n${" ".repeat(indent)}`), false);
    if (i < items.length - 1) state.ensureNewLine();
    else state.closeBlock(item);
  });
}

/**
 * Each item's kind, order and tick as attributes on its own token, from the list around it,
 * GitHub's `[ ]` and a `:::toggle` container around it. markdown-it's lists and toggle containers
 * are only wrappers for a flat list's items, so their tokens go.
 */
function readItems(state: StateCore) {
  const schema: unknown = state.env.schema;
  if (!(schema instanceof Schema) || !schema.nodes.list?.isInGroup("flatList")) return;
  const { tokens } = state;
  // The wrappers around the token being read, innermost last, with how many items each has had.
  // `toggles` has already taken a toggle container's own list away, so its items are its children.
  const open: { kind: "bullet" | "ordered" | "toggle"; start: number; seen: number }[] = [];
  const out: Token[] = [];
  for (let i = 0, token: Token | undefined; (token = tokens[i]); i++) {
    const type = token.type;
    if (type === "bullet_list_open" || type === "ordered_list_open" || type === "container_toggle_open") {
      const kind = type === "ordered_list_open" ? "ordered" : type === "container_toggle_open" ? "toggle" : "bullet";
      open.push({ kind, start: Number(token.attrGet("start")) || 1, seen: 0 });
      continue;
    }
    if (type === "bullet_list_close" || type === "ordered_list_close" || type === "container_toggle_close") {
      open.pop();
      continue;
    }
    const wrapper = open.at(-1);
    if (type === "list_item_open") {
      const inline = tokens[i + 1]?.type === "paragraph_open" ? tokens[i + 2] : undefined;
      const box = inline?.children?.[0]?.type === "checkbox_input" ? inline.children[0] : undefined;
      if (inline?.children && box) inline.children = inline.children.slice(1);
      const kind = wrapper?.kind === "toggle" ? "toggle" : box ? "task" : (wrapper?.kind ?? "bullet");
      token.attrSet("kind", kind);
      if (box && box.attrGet("checked") !== null) token.attrSet("checked", "true");
      if (kind === "ordered" && wrapper && wrapper.seen === 0 && wrapper.start > 1) token.attrSet("order", String(wrapper.start));
      if (wrapper) wrapper.seen++;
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
 * items of one kind is one list, and what is nested under an item is indented under it.
 */
export const defineFlatListMarkdown = () =>
  defineMarkdown({
    nodes: {
      list: (state, node, parent, index, serializer) => {
        // A later item of a run: written with the first.
        const before = parent.maybeChild(index - 1);
        if (isItem(before) && runOf(before) === runOf(node)) return;
        const items = run(parent, index);
        const kind = runOf(node);
        if (kind === "toggle") {
          writeContainer(state, serializer, node, "toggle", {}, (inner) => writeItems(inner, serializer, items, () => "- ", 2));
        } else if (kind === "ordered") {
          const start: number = node.attrs.order ?? 1;
          const width = String(start + items.length - 1).length;
          writeItems(state, serializer, items, (i) => `${String(start + i).padStart(width, " ")}. `, width + 2);
        } else {
          const marker = (i: number) => (items[i]?.attrs.kind === "task" ? `- [${items[i]?.attrs.checked ? "x" : " "}] ` : "- ");
          writeItems(state, serializer, items, marker, 2);
        }
      },
    },
    tokens: {
      list_item: {
        block: "list",
        getAttrs: (token) => ({
          kind: token.attrGet("kind") ?? "bullet",
          checked: token.attrGet("checked") === "true",
          order: Number(token.attrGet("order")) || null,
        }),
      },
    },
    plugins: [toggles, flatItems],
  });
