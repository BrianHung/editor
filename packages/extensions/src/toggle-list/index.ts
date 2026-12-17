import { type Command, inputRule, nodeSpecs, union } from "@editor-components/core";
import { blockType, turnInto } from "../block-types";

import { wrappingInputRule } from "prosemirror-inputrules";
import { isItemOf, toggleList } from "../utils/list";
import type { ToggleLabels } from "./fold";
import { folding } from "./fold-plugin";
import { nodeType } from "../utils/schema";
import { listTypes } from "../utils/list-types";
import { markdownRules, writeContainer } from "@editor-components/markdown/rules";
import { toggles } from "../utils/markdown";

export { isFolded, type ToggleLabels, toggleFold, toggleFoldAt } from "./fold";

/** Wrap the selection in a toggle list, or lift it out of one. */
export const toggleToggleList: Command = toggleList("toggle_list");

/** Options for `collapsibleList`. */
export interface ToggleListOptions {
  /** What typing makes a toggle list: `> ` by default, or null for nothing, leaving `> ` to a quote. */
  trigger?: ">" | null | undefined;
  /** The arrow's name for screen readers. Shared with toggle headings: the first extension's holds. */
  labels?: Partial<ToggleLabels> | undefined;
}

/**
 * Toggle lists: `> ` as you type, so pair with `blockquote({ trigger: '"' })`.
 * Items are ordinary list items (needs list), so Enter, Tab and Shift+Tab work as in any
 * list; an item's first block is its summary and the rest folds away. The arrow before a summary is
 * a button with `aria-expanded`; ⌘Enter in a summary folds it too.
 */
export function collapsibleList({ trigger = ">", labels }: ToggleListOptions = {}) {
  return union(
    nodeSpecs.of({
      toggle_list: {
        content: "list_item+",
        group: "block",
        // Ahead of the bulleted list's `ul`.
        parseDOM: [{ tag: "ul[data-node=toggle_list]", priority: 60 }],
        toDOM: () => ["ul", { "data-node": "toggle_list" }, 0],
      },
    }),
    folding(labels),
    trigger ? inputRule.of(({ schema }) => wrappingInputRule(/^>\s$/, nodeType(schema, "toggle_list"))) : union(),
    blockType.of({
      ...listTypes.toggle,
      group: "list",
      markdown: trigger ?? undefined,
      node: "toggle_list",
      turnInto: turnInto(toggleToggleList, { into: "toggle_list", children: true }),
      isActive: (state) => isItemOf(state, "toggle_list"),
    }),
    collapsibleList.markdown,
  );
}

/** Toggle lists as a container holding the list: `:::toggle`, `- ` items, `:::`. Each item's first line is its summary. */
collapsibleList.markdown = markdownRules.of({
  containers: { toggle_list: true },
  nodes: {
    toggle_list: (state, node) => writeContainer(state, node, "toggle", {}, (inner) => inner.renderList(node, "  ", () => "- ")),
  },
  tokens: { container_toggle: { block: "toggle_list" } },
  plugins: [toggles],
});
