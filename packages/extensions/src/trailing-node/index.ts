import { plugins } from "@editor-components/core";
import { isRemoteTransaction } from "@editor-components/core/binding";
import { changedMapping } from "@editor-components/core/internal";

import { Plugin, PluginKey } from "prosemirror-state";
import { Mapping } from "prosemirror-transform";

/** Options for `trailingNode`. */
export interface TrailingNodeOptions {
  /** The block kept at the end. Default `paragraph`. */
  node?: string | undefined;
}

const key = new PluginKey("trailing-node");

/**
 * Keep an empty paragraph after a last block that isn't one, added by the edit that made the last
 * block something else.
 */
export function trailingNode({ node = "paragraph" }: TrailingNodeOptions = {}) {
  return plugins.of(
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
