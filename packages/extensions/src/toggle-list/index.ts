import { defineInputRule, defineNodes, union } from "@editor-components/core";
import { blockTypes, turnInto } from "../block-types";
import type { Command } from "prosemirror-state";
import { wrappingInputRule } from "prosemirror-inputrules";
import { isItemOf, toggleList } from "../utils/list";
import { defineFolding, type ToggleLabels } from "./fold";
import { nodeType } from "../utils/schema";
import { listTypes } from "../utils/list-types";
import { pastedBlockParsers } from "../clipboard/pasted-blocks";
import { notionToggles } from "./notion";

export { isFolded, type ToggleLabels, toggleFold, toggleFoldAt } from "./fold";

/** Wrap the selection in a toggle list, or lift it out of one. */
export const toggleToggleList: Command = toggleList("toggle_list");

/** Options for `defineToggleList`. */
export interface ToggleListOptions {
  /** What typing makes a toggle list: `> ` by default, or null for nothing, leaving `> ` to a quote. */
  trigger?: ">" | null | undefined;
  /** The arrow's name for screen readers. Shared with toggle headings: the first extension's holds. */
  labels?: Partial<ToggleLabels> | undefined;
}

/**
 * Toggle lists: `> ` as you type, so pair with `defineBlockquote({ trigger: '"' })`.
 * Items are ordinary list items (needs defineList), so Enter, Tab and Shift+Tab work as in any
 * list; an item's first block is its summary and the rest folds away. The arrow before a summary is
 * a button with `aria-expanded`; ⌘Enter in a summary folds it too.
 */
export function defineToggleList({ trigger = ">", labels }: ToggleListOptions = {}) {
  return union(
    defineNodes({
      toggle_list: {
        content: "list_item+",
        group: "block",
        // Ahead of the bulleted list's `ul`.
        parseDOM: [{ tag: "ul[data-node=toggle_list]", priority: 60 }],
        toDOM: () => ["ul", { "data-node": "toggle_list" }, 0],
      },
    }),
    defineFolding(labels),
    pastedBlockParsers.of(notionToggles),
    trigger ? defineInputRule(({ schema }) => wrappingInputRule(/^>\s$/, nodeType(schema, "toggle_list"))) : union(),
    blockTypes.of({
      ...listTypes.toggle,
      group: "list",
      markdown: trigger ?? undefined,
      node: "toggle_list",
      turnInto: turnInto(toggleToggleList, { into: "toggle_list", children: true }),
      isActive: (state) => isItemOf(state, "toggle_list"),
    }),
  );
}
