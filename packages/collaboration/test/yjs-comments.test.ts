import { createState, parseContent, plugins, union } from "@editor-components/core";
import { filterDispatch } from "@editor-components/core/binding";
import { remoteTransactions } from "@editor-components/core/internal";

import { basicSetup } from "@editor-components/basic";
import { addComment, commentsOf, comments } from "@editor-components/comments";
import { prosemirrorToYXmlFragment, undo, ySyncPlugin, ySyncPluginKey, yUndoPlugin } from "y-prosemirror";
import { TextSelection } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import * as Y from "yjs";
import { afterEach, expect, test } from "vitest";
import { yjsPositions } from "../src/yjs";

const views: EditorView[] = [];
afterEach(() => {
  for (const view of views.splice(0)) view.destroy();
});

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

/** Two editors on one Yjs document, with comments and Yjs's undo, their updates passed straight to the other. */
async function peers(content: string) {
  const docs = [new Y.Doc(), new Y.Doc()] as const;
  docs[0].on("update", (update: Uint8Array, origin: unknown) => origin !== "peer" && Y.applyUpdate(docs[1], update, "peer"));
  docs[1].on("update", (update: Uint8Array, origin: unknown) => origin !== "peer" && Y.applyUpdate(docs[0], update, "peer"));
  const extension = (doc: Y.Doc) =>
    union(
      basicSetup(),
      comments(),
      plugins.of(ySyncPlugin(doc.getXmlFragment("prosemirror"))),
      plugins.of(yUndoPlugin()),
      remoteTransactions.of((tr) => tr.getMeta(ySyncPluginKey)?.isChangeOrigin === true),
      yjsPositions(),
    );
  const seed = createState(basicSetup(), { content });
  prosemirrorToYXmlFragment(parseContent(seed.schema, content), docs[0].getXmlFragment("prosemirror"));
  const [ada, bob] = docs.map((doc) => {
    const view = new EditorView(document.createElement("div"), {
      state: createState(extension(doc)),
      dispatchTransaction(this: EditorView, tr) {
        const next = filterDispatch(this.state, tr);
        if (next) this.updateState(this.state.apply(next));
      },
    });
    views.push(view);
    return view;
  }) as [EditorView, EditorView];
  await settle();
  return { ada, bob };
}

const anchors = (view: EditorView) => commentsOf(view.state).comments.map((c) => `${c.from}-${c.to} ${view.state.doc.textBetween(c.from, c.to)}`);

test("Yjs undo after a peer edit restores cut comment text", async () => {
  // with y-prosemirror, Yjs's undo after a peer's edit puts a comment's cut text back inside it
  const { ada, bob } = await peers("<p>xx abc abc yy</p>");
  // The comment covers the second "abc"; Ada deletes its start, then Bob types an "abc" before it.
  addComment("c", { from: 8, to: 11 })(ada.state, ada.dispatch);
  ada.dispatch(ada.state.tr.setSelection(TextSelection.create(ada.state.doc, 7, 9)).deleteSelection());
  await settle();
  bob.dispatch(bob.state.tr.insertText("abc ", 1));
  await settle();
  undo(ada.state);
  await settle();
  expect(ada.state.doc.textContent).toBe("abc xx abc abc yy");
  expect(anchors(ada)).toEqual(["12-15 abc"]);
});
