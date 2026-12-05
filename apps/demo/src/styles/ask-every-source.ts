import { definePlugin } from "@editor-components/core";
import { Plugin } from "prosemirror-state";

/**
 * A stopgap until autocomplete asks every source in one transaction: it asks one per appended
 * transaction, and ProseMirror doesn't show a plugin the transaction it appended itself, so only the
 * first source was ever asked. This appends an empty transaction after each of autocomplete's, so it
 * is called again for the next source. Delete it once `@editor-components/autocomplete` does that.
 */
export const askEverySource = definePlugin(
  new Plugin({
    appendTransaction: (trs, _old, state) => (trs.some((tr) => tr.getMeta("autocomplete$")) ? state.tr.setMeta("addToHistory", false) : null),
  }),
);
