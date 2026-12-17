import { createState, definePlugin, dispatchTransaction, isRemoteTransaction, parseContent, transactionListeners, union } from "@editor-components/core";
import { isUndoRedo } from "@editor-components/core/internal";
import { defineBasicExtension } from "@editor-components/basic";
import { defineBlockIds } from "@editor-components/block-ids";
import { addComment, type CommentRange, defineComments } from "@editor-components/comments";
import { TextSelection } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import { afterEach, expect, test } from "vitest";
import { prosemirrorToYXmlFragment, undo, yUndoPlugin, yXmlFragmentToProseMirrorRootNode } from "y-prosemirror";
import * as Y from "yjs";
import { defineYjsPositions, defineYjsSync } from "../src/yjs";

const views: EditorView[] = [];
afterEach(() => {
  for (const view of views.splice(0)) view.destroy();
});
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

// defineYjsSync calls every transaction y-prosemirror dispatches remote (`isChangeOrigin`), and
// y-prosemirror dispatches this person's own Yjs undo that way too (`isUndoRedoOperation`). So
// ⌘Z after deleting commented text puts the anchor back here, but `onChange` (which never reports
// a remote edit) isn't called: the app keeps the orphaned anchor it was told of, and the comment
// is lost the next time it loads the anchors (`setComments`), here and for every other peer.
test("Yjs's undo of this person's own delete is this person's edit: onChange reports the comment put back", async () => {
  const doc = new Y.Doc();
  const content = "<p>Hello world</p>";
  prosemirrorToYXmlFragment(parseContent(createState(defineBasicExtension()).schema, content), doc.getXmlFragment("pm"));
  const reported: (readonly CommentRange[])[] = [];
  const remote: boolean[] = [];
  const history: boolean[] = [];
  const view = new EditorView(document.createElement("div"), {
    state: createState(
      union(
        defineBasicExtension(),
        defineComments({ onChange: (c) => void reported.push(c) }),
        defineYjsSync(doc.getXmlFragment("pm")),
        definePlugin(yUndoPlugin()),
        defineYjsPositions(),
        transactionListeners.of(({ transactions, state }) => {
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
  views.push(view);
  await settle();
  addComment("c", { from: 7, to: 12 })(view.state, view.dispatch);
  view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 7, 12)).deleteSelection());
  await settle();
  expect(reported.at(-1)?.[0]?.orphaned).toBe(true);
  remote.length = 0;
  history.length = 0;
  undo(view.state);
  await settle();
  expect(view.state.doc.textContent).toBe("Hello world");
  expect(remote).toEqual([false]);
  // An undo, as prosemirror-history's is: the suggest mode and comments take it back rather than record it.
  expect(history).toEqual([true]);
  expect(reported.at(-1)?.[0]).toMatchObject({ from: 7, to: 12, orphaned: false });
});

// y-prosemirror doesn't write a transaction it draws itself, nor what other plugins append to it:
// the ids block ids gave the blocks a ⌘Z put back stayed in this editor, its peers never saw
// them, and the next edit here carried them into its own undo step.
test("what plugins append to Yjs's undo reaches the fragment", async () => {
  const doc = new Y.Doc();
  const fragment = doc.getXmlFragment("pm");
  const extension = union(defineBasicExtension(), defineBlockIds(), defineYjsSync(fragment), definePlugin(yUndoPlugin()), defineYjsPositions());
  prosemirrorToYXmlFragment(parseContent(createState(extension).schema, "<p>Hello</p>"), fragment);
  const view = new EditorView(document.createElement("div"), { state: createState(extension), dispatchTransaction });
  views.push(view);
  await settle();
  view.dispatch(view.state.tr.insertText(" world", 6));
  await settle();
  undo(view.state);
  await settle();
  expect(view.state.doc.firstChild?.attrs.id).toEqual(expect.any(String));
  expect(yXmlFragmentToProseMirrorRootNode(fragment, view.state.schema).toJSON()).toEqual(view.state.doc.toJSON());
});
