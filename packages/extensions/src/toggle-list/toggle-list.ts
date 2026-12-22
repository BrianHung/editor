import type { NodeSpec } from "prosemirror-model";
import { type Command, inputRule, nodeSpecs, union, type Extension } from "@editor-components/core";
import { sameFor } from "@editor-components/core/internal";
import { toggleList, isItemOf } from "../utils/list";
import { blockType, turnInto } from "../block-types";
import { wrappingInputRule } from "prosemirror-inputrules";
import { folding } from "./fold-plugin";
import { nodeType } from "../utils/schema";
import { listTypes } from "../utils/list-types";
import { markdownRules, writeContainer } from "@editor-components/markdown/rules";
import { toggles } from "../utils/markdown";

/** Wrap the selection in a toggle list, or lift it out of one. */
const toggleToggleList: Command = toggleList("toggle_list");

/** Options for `collapsibleList`. */
export interface ToggleListOptions {
  /** What typing makes a toggle list: `> ` by default, or null for nothing, leaving `> ` to a quote. */
  trigger?: ">" | null | undefined;
}

// One object for every call, so adding the feature twice adds one spec.
const toggleListSpecs = {
  toggle_list: {
    content: "list_item+",
    group: "block",
    // Ahead of the bulleted list's `ul`.
    parseDOM: [{ tag: "ul[data-node=toggle_list]", priority: 60 }],
    toDOM: () => ["ul", { "data-node": "toggle_list" }, 0],
  },
} satisfies Record<string, NodeSpec>;

// Made once for each set of options, so the feature added twice adds the same parts.
const collapsibleListParts = sameFor(
  (trigger: Exclude<ToggleListOptions["trigger"], undefined>): Extension =>
    union(
      nodeSpecs.of(toggleListSpecs),
      folding,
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
    ),
);

/**
 * Toggle lists: `> ` as you type, so pair with `blockquote({ trigger: '"' })`.
 * Items are ordinary list items (needs list), so Enter, Tab and Shift+Tab work as in any
 * list; an item's first block is its summary and the rest folds away. The arrow before a summary is
 * a button with `aria-expanded`; ⌘Enter in a summary folds it too.
 */
export function collapsibleList({ trigger = ">" }: ToggleListOptions = {}): Extension {
  return collapsibleListParts(trigger);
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

/** Wrap the selected blocks in a toggle list, or turn the one they are in back into text. */
collapsibleList.toggle = toggleToggleList;
