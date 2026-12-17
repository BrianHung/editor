import { createState, definePlugin, parseContent, union } from "@editor-components/core";
import { remoteTransactions } from "@editor-components/core/internal";
import { filterDispatch } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/basic";
import { BlockSelection, defineBlockSelection, isBlockSelection } from "@editor-components/block-selection";
import { isFolded, toggleFoldAt } from "@editor-components/extensions/toggle-list";
import { prosemirrorToYXmlFragment, ySyncPlugin, ySyncPluginKey } from "y-prosemirror";
import { EditorView } from "prosemirror-view";
import * as Y from "yjs";
import { afterEach, expect, test } from "vitest";
import { collaboratorsOf, defineCollaborationCursors, setCollaborators } from "../src";

const views: EditorView[] = [];
afterEach(() => {
  for (const view of views.splice(0)) view.destroy();
});

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

/** Two editors on one Yjs document, each drawn, their updates passed straight to the other. */
async function peers(content: string) {
  const docs = [new Y.Doc(), new Y.Doc()] as const;
  docs[0].on("update", (update: Uint8Array, origin: unknown) => origin !== "peer" && Y.applyUpdate(docs[1], update, "peer"));
  docs[1].on("update", (update: Uint8Array, origin: unknown) => origin !== "peer" && Y.applyUpdate(docs[0], update, "peer"));
  const extension = (doc: Y.Doc) =>
    union(
      defineBasicExtension(),
      defineBlockSelection({ marquee: false }),
      definePlugin(ySyncPlugin(doc.getXmlFragment("prosemirror"))),
      remoteTransactions.of((tr) => tr.getMeta(ySyncPluginKey)?.isChangeOrigin === true),
      defineCollaborationCursors(),
    );
  const seed = createState(defineBasicExtension(), { content });
  prosemirrorToYXmlFragment(parseContent(seed.schema, content), docs[0].getXmlFragment("prosemirror"));
  const [ada, bob] = docs.map((doc) => {
    const view = new EditorView(document.createElement("div"), {
      state: createState(extension(doc)),
      // As Editor.Root dispatches. The binding dispatches while the view is being made.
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

test("with y-prosemirror, another peer's keystroke keeps folds and cursors here where they were in the text", async () => {
  const { ada, bob } = await peers("<p>intro</p><ul data-node='toggle_list'><li><p>summary</p><p>body</p></li></ul>");
  expect(bob.state.doc.toJSON()).toEqual(ada.state.doc.toJSON());
  // Bob folds the toggle and sees Ada's cursor on "summary".
  toggleFoldAt(8)(bob.state, bob.dispatch);
  setCollaborators([{ id: "ada", name: "Ada", color: "#2383e2", anchor: 10, head: 17 }])(bob.state, bob.dispatch);
  // Ada types before both; y-prosemirror writes it to Bob as one step over the whole document.
  ada.dispatch(ada.state.tr.insertText("x", 1));
  await settle();
  expect(bob.state.doc.firstChild?.textContent).toBe("xintro");
  expect(isFolded(bob.state, 9)).toBe(true);
  expect(bob.dom.querySelector("ul[data-node=toggle_list] > li")?.hasAttribute("data-folded")).toBe(true);
  expect(collaboratorsOf(bob.state)).toEqual([{ id: "ada", name: "Ada", color: "#2383e2", anchor: 11, head: 18 }]);
  expect(bob.dom.querySelector("[data-collaborator-selection]")?.textContent).toBe("summary");
});

test("blocks selected as blocks stay so, mapped, when a peer types elsewhere", async () => {
  const { ada, bob } = await peers("<p>one</p><p>two</p><p>three</p>");
  ada.dispatch(ada.state.tr.setSelection(BlockSelection.create(ada.state.doc, 5, 10)));
  bob.dispatch(bob.state.tr.insertText("x", 1));
  await settle();
  expect(ada.state.doc.firstChild?.textContent).toBe("xone");
  const selection = ada.state.selection;
  expect(isBlockSelection(selection) && selection.blocks.map((block) => block.node.textContent)).toEqual(["two", "three"]);
});
