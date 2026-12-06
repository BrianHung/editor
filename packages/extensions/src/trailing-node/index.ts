import { definePlugin } from "@editor-components/core";
import { Plugin, PluginKey } from "prosemirror-state";

/** Options for `defineTrailingNode`. */
export interface TrailingNodeOptions {
  /** The block kept at the end. Default `paragraph`. */
  node?: string;
}

const key = new PluginKey("trailing-node");

/**
 * Keeps an empty paragraph after a last block that isn't one (a table, a code block, an image), so
 * there is always somewhere to click or arrow to below it and keep writing. The paragraph is part
 * of the change that needed it, so undoing that change removes it too.
 */
export function defineTrailingNode({ node = "paragraph" }: TrailingNodeOptions = {}) {
  return definePlugin(
    ({ schema }) =>
      new Plugin({
        key,
        appendTransaction(transactions, _old, state) {
          const type = schema.nodes[node];
          if (!type || !transactions.some((tr) => tr.docChanged)) return null;
          const last = state.doc.lastChild;
          if (!last || last.type === type) return null;
          if (!state.doc.canReplaceWith(state.doc.childCount, state.doc.childCount, type)) return null;
          // Appended, it joins the edit that needed it in history: undo takes both back, and an edit kept
          // out of history (a collaborator's, a sync's) keeps its paragraph out too.
          return state.tr.insert(state.doc.content.size, type.create());
        },
      }),
  );
}
