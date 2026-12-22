import { type Command, deleteBackward, inputRule, nodeSpecs, union, type Extension } from "@editor-components/core";
import { isInCode } from "@editor-components/core/internal";
import { Fragment, type Node, NodeRange, type NodeSpec } from "prosemirror-model";
import { type EditorState, NodeSelection, type Transaction, TextSelection } from "prosemirror-state";
import { sharedAttrs } from "../utils/schema";
import { heading } from "../heading";

import { blockType, turnInto } from "../block-types";
import { InputRule } from "prosemirror-inputrules";
import { liftTarget } from "prosemirror-transform";
import { folding } from "../toggle-list/fold-plugin";
import { markdownRules, writeContainer } from "@editor-components/markdown/rules";
import { toggles } from "../utils/markdown";

const headingAttrsOf = heading.attrsOf;

export { isFolded, toggleFold, toggleFoldAt } from "../toggle-list/fold";

/** The toggle heading whose heading holds the cursor, if any. */
function toggleHeadingAt(state: EditorState) {
  const { $from } = state.selection;
  if ($from.depth < 2 || $from.index(-1) !== 0 || $from.parent.type.name !== "heading") return null;
  const node = $from.node(-1);
  return node.type.name === "toggle_heading" ? { pos: $from.before(-1), node, heading: $from.parent } : null;
}

/** Whether the cursor is in a toggle heading's heading (of `level`, when given). */
const isToggleHeading = (state: EditorState, level?: number) => {
  const at = toggleHeadingAt(state);
  return !!at && (level === undefined || headingAttrsOf(at.heading).level === level);
};

/** Where a toggle heading of `level` would go at `pos` (`wrapInToggleHeading`), or null where it can't. */
function toggleHeadingRange(doc: Node, pos: number, level: number, until = pos) {
  const { heading, toggle_heading: toggle } = doc.type.schema.nodes;
  if (!heading || !toggle) return null;
  const $pos = doc.resolve(pos);
  const block = $pos.parent;
  const parent = $pos.node(-1);
  const index = $pos.index(-1);
  let end = index + 1;
  if (block.type === heading) {
    for (; end < parent.childCount; end++) {
      const next = parent.child(end);
      const title = next.type === toggle ? next.firstChild : next;
      if (title?.type === heading && headingAttrsOf(title).level <= level) break;
    }
  }
  const $to = doc.resolve(until);
  if ($to.depth >= $pos.depth && $to.node($pos.depth - 1) === parent) end = Math.max(end, $to.indexAfter($pos.depth - 1));
  if (!parent.canReplaceWith(index, end, toggle)) return null;
  // The same block, so attributes both types have (a block id) are kept.
  const attrs = { ...sharedAttrs(block, heading), level };
  const blocks = [heading.create(attrs, block.content, block.marks)];
  for (let i = index + 1; i < end; i++) blocks.push(parent.child(i));
  if (!toggle.validContent(Fragment.from(blocks))) return null;
  return { heading, toggle, attrs, block, $pos, to: $pos.posAtIndex(end, -1) };
}

/**
 * Make the textblock at `pos` a heading of `level` inside a toggle heading. A heading takes its
 * section in with it: the blocks after it, up to the next heading of `level` or higher. Blocks up to
 * `until` (the selection's end) go in too.
 */
function wrapInToggleHeading(tr: Transaction, pos: number, level: number, until = pos): boolean {
  const range = toggleHeadingRange(tr.doc, pos, level, until);
  if (!range) return false;
  const { heading, toggle, attrs, block, $pos, to } = range;
  const from = $pos.before();
  tr.setBlockType(from, from + block.nodeSize, heading, (node) => ({ ...sharedAttrs(node, heading), ...attrs }));
  tr.wrap(new NodeRange(tr.doc.resolve(from), tr.doc.resolve(to), $pos.depth - 1), [{ type: toggle }]);
  return true;
}

/**
 * Make the block at the cursor a toggle heading of `level`, or set the level of the toggle heading
 * it is already in, failing when it is that level. A heading keeps its section inside, and the other
 * blocks the selection covers go inside too.
 */
const setToggleHeading =
  ({ level }: { level: number }): Command =>
  (state, dispatch) => {
    const at = toggleHeadingAt(state);
    if (at) {
      if (headingAttrsOf(at.heading).level === level) return false;
      dispatch?.(state.tr.setNodeMarkup(at.pos + 1, null, { ...at.heading.attrs, level }));
      return true;
    }
    // A textblock selected whole (by its handle) is turned as a cursor in it would be.
    const whole = state.selection instanceof NodeSelection && state.selection.node.isTextblock;
    const $from = whole ? state.doc.resolve(state.selection.from + 1) : state.selection.$from;
    const until = whole ? state.selection.to - 1 : state.selection.to;
    if (!$from.parent.isTextblock || isInCode($from) || $from.depth < 1) return false;
    if (!toggleHeadingRange(state.doc, $from.pos, level, until)) return false;
    if (dispatch) {
      const tr = state.tr;
      wrapInToggleHeading(tr, $from.pos, level, until);
      dispatch(tr.scrollIntoView());
    }
    return true;
  };

/** Make the toggle heading at the cursor a plain heading again: what was inside follows it. */
const unsetToggleHeading: Command = (state, dispatch) => {
  const at = toggleHeadingAt(state);
  if (!at) return false;
  if (dispatch) {
    // Lifted out rather than rebuilt, so positions inside it (a comment, a peer's cursor) map through.
    const range = new NodeRange(state.doc.resolve(at.pos + 1), state.doc.resolve(at.pos + at.node.nodeSize - 1), state.doc.resolve(at.pos + 1).depth);
    const target = liftTarget(range);
    const tr = target === null ? state.tr.replaceWith(at.pos, at.pos + at.node.nodeSize, at.node.content) : state.tr.lift(range, target);
    dispatch(tr.setSelection(TextSelection.create(tr.doc, at.pos + 1 + state.selection.$from.parentOffset)).scrollIntoView());
  }
  return true;
};

/** Backspace at the start of a toggle heading makes it a plain heading first. */
const backspaceToHeading: Command = (state, dispatch) => {
  const { $from, empty } = state.selection;
  if (!empty || $from.parentOffset !== 0) return false;
  return unsetToggleHeading(state, dispatch);
};

// One object for every call, so adding the feature twice adds one spec.
const toggleHeadingSpecs = {
  toggle_heading: {
    content: "heading block*",
    group: "block",
    defining: true,
    parseDOM: [{ tag: "div[data-node=toggle_heading]" }],
    toDOM: () => ["div", { "data-node": "toggle_heading" }, 0],
  },
} satisfies Record<string, NodeSpec>;

// Made once, so the feature added twice adds the same parts, which the configuration takes once.
let made: Extension | undefined;

/**
 * Toggle headings: a heading whose blocks fold away under it, as a toggle list's do. `> ` at the
 * start of a heading makes it one, as does `collapsibleHeading.set({ level })`; Enter at the end of an
 * open one starts the first block inside, ⌘Enter folds it, and Backspace at its start makes it a
 * plain heading again. Needs heading; works with or without collapsibleList.
 */
export function collapsibleHeading(): Extension {
  return (made ??= union(
    nodeSpecs.of(toggleHeadingSpecs),
    folding,
    deleteBackward.handlers.of(backspaceToHeading),
    inputRule.of(
      () =>
        new InputRule(/^>\s$/, (state, _match, start, end) => {
          const $start = state.doc.resolve(start);
          if ($start.parent.type.name !== "heading" || toggleHeadingAt(state)) return null;
          const tr = state.tr.delete(start, end);
          return wrapInToggleHeading(tr, start, headingAttrsOf($start.parent).level) ? tr : null;
        }),
    ),
    ...[1, 2, 3, 4].map((level) =>
      blockType.of({
        id: `toggle-heading-${level}`,
        title: `Toggle heading ${level}`,
        description: `Hide content inside ${["a large", "a medium", "a small", "the smallest"][level - 1]} heading.`,
        group: "text",
        keywords: [`h${level}`, "collapse", "expand", "fold"],
        icon: `toggleHeading${level}`,
        markdown: `${"#".repeat(level)} >`,
        node: "toggle_heading",
        turnInto: turnInto(setToggleHeading({ level }), { into: "toggle_heading", children: true }),
        active: (state) => isToggleHeading(state, level),
      }),
    ),
    collapsibleHeading.markdown,
  ));
}

/** Toggle headings as a container holding the heading and its blocks: `:::toggle`, `## Heading`, the blocks, `:::`. */
collapsibleHeading.markdown = markdownRules.of({
  containers: { toggle_heading: true },
  nodes: {
    toggle_heading: (state, node) => writeContainer(state, node, "toggle", {}, (inner) => inner.renderContent(node)),
  },
  tokens: { container_toggle_heading: { block: "toggle_heading" } },
  plugins: [toggles],
});

/** Whether the cursor is in a toggle heading's heading (of `level`, when given): `collapsibleHeading.isActive(state, level?)`. */
collapsibleHeading.isActive = isToggleHeading;

/** Make the block at the cursor a toggle heading of `level`, or set the level of the one it is in. */
collapsibleHeading.set = setToggleHeading;
