import { type Command, deleteBackward, inputRule, nodeSpecs, union } from "@editor-components/core";
import { blockType, turnInto } from "../block-types";
import { InputRule } from "prosemirror-inputrules";
import { NodeRange } from "prosemirror-model";
import { TextSelection } from "prosemirror-state";
import { liftTarget } from "prosemirror-transform";
import type { ToggleLabels } from "../toggle-list/fold";
import { folding } from "../toggle-list/fold-plugin";
import { markdownRules, writeContainer } from "@editor-components/markdown/rules";
import { toggles } from "../utils/markdown";
import { headingAttrsOf } from "../heading/commands";
import { toggleHeadingAt, isToggleHeading, wrapInToggleHeading, setToggleHeading } from "./commands";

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

/** Options for `collapsibleHeading`. */
export interface ToggleHeadingOptions {
  /** The arrow's name for screen readers. Shared with toggle lists: the first extension's holds. */
  labels?: Partial<ToggleLabels> | undefined;
}

/**
 * Toggle headings: a heading whose blocks fold away under it, as a toggle list's do. `> ` at the
 * start of a heading makes it one, as does `setToggleHeading({ level })`; Enter at the end of an
 * open one starts the first block inside, ⌘Enter folds it, and Backspace at its start makes it a
 * plain heading again. Needs heading; works with or without collapsibleList.
 */
export function collapsibleHeading({ labels }: ToggleHeadingOptions = {}) {
  return union(
    nodeSpecs.of({
      toggle_heading: {
        content: "heading block*",
        group: "block",
        defining: true,
        parseDOM: [{ tag: "div[data-node=toggle_heading]" }],
        toDOM: () => ["div", { "data-node": "toggle_heading" }, 0],
      },
    }),
    folding(labels),
    deleteBackward.handler(backspaceToHeading),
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
        isActive: (state) => isToggleHeading(state, level),
      }),
    ),
    collapsibleHeading.markdown,
  );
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
