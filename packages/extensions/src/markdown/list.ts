import { markdownRules, skipBlankLine, type Token } from "@editor-components/markdown";
import type { Node } from "prosemirror-model";
import { orderedListAttrsOf } from "@editor-components/extensions/list";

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

/** Each list's and to-do's marker among `parent`'s children, by index, worked out once per parent (`markers`). */
const known = new WeakMap<Node, readonly string[]>();

/**
 * The markers of `parent`'s lists and to-dos, in one pass. Two lists in a row would read back as
 * one, so a run of them alternates: bulleted lists and to-dos `-` and `*` (to-dos are written as
 * bulleted items, a row of them one list), numbered lists `.` and `)`.
 */
function markers(parent: Node): readonly string[] {
  let list = known.get(parent);
  if (list) return list;
  const out: string[] = [];
  // How many bulleted lists (a row of to-dos one) and numbered lists come right before.
  let bullets = 0;
  let numbered = 0;
  parent.forEach((child, _, i) => {
    const name = child.type.name;
    const next = parent.maybeChild(i + 1)?.type.name;
    out.push(name === "ordered_list" ? (numbered % 2 ? ") " : ". ") : bullets % 2 ? "* " : "- ");
    numbered = name === "ordered_list" ? numbered + 1 : 0;
    if (name === "bullet_list" || (name === "checklist_item" && next !== "checklist_item")) bullets++;
    else if (name !== "checklist_item") bullets = 0;
  });
  known.set(parent, (list = out));
  return list;
}

/**
 * The marker of the bulleted list or to-do at `index`: `-`, or `*` where it would otherwise run on
 * from the list before it (`markers`).
 */
export const bulletAt = (parent: Node, index: number): "- " | "* " => (markers(parent)[index] === "* " ? "* " : "- ");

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
export const defineListMarkdown = () =>
  markdownRules.of({
    nodes: {
      bullet_list: (state, node, parent, index) => {
        const bullet = bulletAt(parent, index);
        state.renderList(looseWhereNeeded(node), "  ", () => bullet);
      },
      ordered_list: (state, node, parent, index) => {
        const start = orderedListAttrsOf(node).order;
        const end = markers(parent)[index] ?? ". ";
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
