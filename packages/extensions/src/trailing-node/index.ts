import { changedMapping, definePlugin, isRemoteTransaction } from "@editor-components/core";
import { Plugin, PluginKey } from "prosemirror-state";
import { Mapping } from "prosemirror-transform";

/** Options for `defineTrailingNode`. */
export interface TrailingNodeOptions {
  /** The block kept at the end. Default `paragraph`. */
  node?: string;
}

const key = new PluginKey("trailing-node");

/**
 * Keeps an empty paragraph after a last block that isn't one (a table, a code block, an image), so
 * there is always somewhere to click or arrow to below it and keep writing.
 *
 * The paragraph is added by the edit that makes the last block something else: one that inserts a
 * block at the end, or turns or deletes the paragraph that was there. It is part of that edit, so
 * undoing the edit removes it too. Editing inside a last block that was already there adds nothing,
 * and neither does another peer's edit (`isRemoteTransaction`), whose own paragraph arrives with it;
 * so two people editing the end of a document at once don't each add one.
 */
export function defineTrailingNode({ node = "paragraph" }: TrailingNodeOptions = {}) {
  return definePlugin(
    ({ schema }) =>
      new Plugin({
        key,
        appendTransaction(transactions, old, state) {
          const type = schema.nodes[node];
          if (!type || !transactions.some((tr) => tr.docChanged) || transactions.some((tr) => isRemoteTransaction(tr, state))) return null;
          const { doc } = state;
          const last = doc.lastChild;
          if (!last || last.type === type || !doc.canReplaceWith(doc.childCount, doc.childCount, type)) return null;
          const before = old.doc.lastChild;
          if (before && before.type !== type) {
            // The last block is the one that was last before, edited: it never had a paragraph after it.
            const mapping = new Mapping();
            for (const tr of transactions) mapping.appendMapping(changedMapping(tr));
            const was = mapping.mapResult(old.doc.content.size - before.nodeSize, 1);
            if (!was.deleted && was.pos === doc.content.size - last.nodeSize) return null;
          }
          return state.tr.insert(doc.content.size, type.create());
        },
      }),
  );
}
