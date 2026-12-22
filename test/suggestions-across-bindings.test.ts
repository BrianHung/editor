import * as A from "@automerge/automerge";
import { basicSchemaAdapter, type DocHandle, pmDocFromSpans, pmNodeToSpans } from "@automerge/prosemirror";
import { automergeSync } from "@editor-components/collaboration/automerge";
import { createState, markSpecs, mode, nodeSpecs, setMode, toggleBlockType, union } from "@editor-components/core";
import { dispatchTransaction } from "@editor-components/core/binding";
import { suggestions, review } from "@editor-components/review";
import { TextSelection } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import { afterEach, expect, test, vi } from "vitest";
import { type Binding, loroPage, yjsPage } from "./fuzz/collab";

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
const destroyed: (() => void)[] = [];
afterEach(() => {
  for (const destroy of destroyed.splice(0)) destroy();
});

// A block suggestion is a mark on the blocks' nodes, which y-prosemirror and loro-prosemirror didn't
// write: the other peer got the old block and the new one both, as plain content.
test.each([yjsPage, loroPage] as Binding[])("a block suggested under $name reaches the peer", async (binding) => {
  const peers = binding.peers(2);
  destroyed.push(...peers.map((peer) => () => peer.destroy()));
  await settle();
  const exchange = () => {
    for (const [from, to] of [
      [0, 1],
      [1, 0],
    ] as const)
      for (const update of peers[from]!.take()) peers[to]!.receive(update);
  };
  exchange();
  await settle();
  const [{ view: ada }, { view: bob }] = peers as [(typeof peers)[0], (typeof peers)[0]];
  setMode("suggest")(ada.state, ada.dispatch);
  ada.dispatch(ada.state.tr.setSelection(TextSelection.create(ada.state.doc, 3)));
  toggleBlockType(ada.state.schema.nodes.heading!, { level: 1 })(ada.state, ada.dispatch, ada);
  await settle();
  exchange();
  await settle();
  expect(review.changesOf(ada.state)).toHaveLength(1);
  expect(bob.state.doc.toJSON()).toEqual(ada.state.doc.toJSON());
  expect(review.changesOf(bob.state)).toHaveLength(1);
});

test("Automerge refuses a block mark suggestion", async () => {
  // Automerge, which keeps no marks on blocks, refuses a suggestion that marks one and records typing
  type Text = { text: string };
  const { schema } = basicSchemaAdapter;
  const page = schema.node("doc", null, [schema.node("paragraph", null, [schema.text("One two")])]);
  let doc = A.change(A.from<Text>({ text: "" }), (d) => A.updateSpans(d, ["text"], pmNodeToSpans(basicSchemaAdapter, page)));
  const handle: DocHandle<Text> = {
    doc: () => doc,
    change: (fn) => void (doc = A.change(doc, fn)),
    on: () => {},
    off: () => {},
  };
  const { nodes, marks } = schema.spec;
  const view = new EditorView(document.createElement("div"), {
    state: createState(
      union(
        nodeSpecs.of(nodes.toObject()),
        markSpecs.of(marks.toObject()),
        mode({ mode: "suggest" }),
        suggestions(),
        automergeSync({ handle, path: ["text"], adapter: basicSchemaAdapter }),
      ),
      { content: pmDocFromSpans(basicSchemaAdapter, A.spans(doc, ["text"])) },
    ),
    dispatchTransaction,
  });
  destroyed.push(() => view.destroy());
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  const before = view.state.doc;
  view.dispatch(view.state.tr.setBlockType(4, 4, view.state.schema.nodes.heading!, { level: 1 }));
  expect(view.state.doc.eq(before)).toBe(true);
  expect(warn).toHaveBeenCalledWith(expect.stringContaining("[review/block-marks-not-kept]"));
  warn.mockRestore();
  view.dispatch(view.state.tr.insertText("!", 8));
  expect(review.changesOf(view.state)).toHaveLength(1);
  expect(pmDocFromSpans(basicSchemaAdapter, A.spans(doc, ["text"])).textContent).toBe("One two!");
});
