import { createState, plugins, transactionListener, union } from "@editor-components/core";
import { dispatchTransaction, isRemoteTransaction } from "@editor-components/core/binding";
import { isUndoRedo } from "@editor-components/core/internal";

import { basicSetup } from "@editor-components/basic";
import { LoroDoc } from "loro-crdt";
import { type LoroDocType, LoroUndoPlugin, undo } from "loro-prosemirror";
import { EditorView } from "prosemirror-view";
import { afterEach, expect, test } from "vitest";
import { loroSync } from "../src/loro";

let view: EditorView | undefined;
afterEach(() => view?.destroy());
const settle = () => new Promise((resolve) => setTimeout(resolve, 10));

// loro-prosemirror dispatches this person's own Loro undo as "non-local-updates" (it re-renders
// from the doc on an event `by: "local"` with `origin: "undo"`), and loroSync calls every
// such transaction another peer's: comments don't report what the undo put back, block ids and
// the suggest mode skip it, as for a Yjs undo.
test("Loro undo of own typing is local, not a peer's", async () => {
  // Loro's undo of this person's own typing is this person's edit, not another peer's
  const doc: LoroDocType = new LoroDoc();
  const remote: boolean[] = [];
  const history: boolean[] = [];
  view = new EditorView(document.createElement("div"), {
    state: createState(
      union(
        basicSetup(),
        loroSync({ doc }),
        plugins.of(LoroUndoPlugin({ doc })),
        transactionListener.of(({ transactions, state }) => {
          for (const tr of transactions)
            if (tr.docChanged) {
              remote.push(isRemoteTransaction(tr, state));
              history.push(isUndoRedo(tr, state));
            }
        }),
      ),
    ),
    dispatchTransaction,
  });
  await settle();
  view.dispatch(view.state.tr.insertText("Hello", 1));
  await settle();
  remote.length = 0;
  history.length = 0;
  undo(view.state, view.dispatch);
  await settle();
  expect(view.state.doc.textContent).toBe("");
  expect(remote).toEqual([false]);
  // An undo, as prosemirror-history's is: the suggest mode and comments take it back rather than record it.
  expect(history).toEqual([true]);
});
