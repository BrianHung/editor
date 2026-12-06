import { defineInputRule, defineNodes, union } from "@editor-components/core";
import { wrappingInputRule } from "prosemirror-inputrules";
import { toggleListOf } from "../list";
import { defineFolding } from "./fold";

export { isFolded, toggleFold } from "./fold";

/** Wrap the selection in a toggle list, or lift it out of one. */
export const toggleToggleList = () => toggleListOf("toggle_list");

/** Options for `defineToggleList`. */
export interface ToggleListOptions {
  /** Whether `> ` makes a toggle list as you type. Default true; false leaves `> ` to a quote. */
  inputRule?: boolean;
}

/**
 * Toggle lists: `> ` as you type, so pair with `defineBlockquote({ trigger: '"' })`.
 * Items are ordinary list items (needs defineList), so Enter, Tab and Shift+Tab work as in any
 * list; an item's first block is its summary and the rest folds away. The arrow before a summary is
 * a button with `aria-expanded`; ⌘Enter in a summary folds it too.
 */
export function defineToggleList({ inputRule = true }: ToggleListOptions = {}) {
  return union(
    defineNodes({
      toggle_list: {
        content: "list_item+",
        group: "block",
        // Ahead of the bulleted list's `ul`.
        parseDOM: [{ tag: "ul[data-toggle-list]", priority: 60 }],
        toDOM: () => ["ul", { "data-toggle-list": "" }, 0],
      },
    }),
    defineFolding(),
    inputRule ? defineInputRule(({ schema }) => wrappingInputRule(/^>\s$/, schema.nodes.toggle_list!)) : union(),
  );
}
