import * as A from "@automerge/automerge";
import { basicSchemaAdapter, type DocHandle, pmDocFromSpans, pmNodeToSpans, syncPlugin } from "@automerge/prosemirror";
import { history } from "prosemirror-history";
import { EditorState } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import { expect, test } from "vitest";

// docs/upstream/automerge-prosemirror-batches.md, with nothing of ours: two editors on
// @automerge/prosemirror's syncPlugin. Changes that arrive together (a sync message's, or ones held
// back until what they follow came) are drawn from their patches at once, which throws where one
// peer marked text the other deleted. The collaboration fuzz's SEED=332 at FUZZ_RUNS=1000, shrunk;
// defineAutomergeSync draws such a change from the replica instead. It turns red when a release
// fixes it.
type Text = { text: string };
const path = ["text"];
const { schema } = basicSchemaAdapter;
const list = schema.node("bullet_list", null, [schema.node("list_item", null, [schema.node("paragraph", null, [schema.text("Three")])])]);
const page = schema.node("doc", null, [schema.node("paragraph", null, [schema.text("One two")]), list, schema.node("paragraph", null, [schema.text("Four")])]);
const start = A.change(A.from<Text>({ text: "" }), (d) => A.updateSpans(d, path, pmNodeToSpans(basicSchemaAdapter, page)));

/** An editor over its own copy of `start`: what it changes goes to `outbox`, one message per change. */
function peer() {
  let doc = A.clone(start);
  const listeners = new Set<Parameters<DocHandle<Text>["on"]>[1]>();
  const outbox: A.Change[][] = [];
  const apply = (update: (doc: A.Doc<Text>, options: A.ChangeOptions<Text>) => A.Doc<Text>) => {
    const before = doc;
    let patches: A.Patch[] = [];
    let patchInfo: A.PatchInfo<Text> | undefined;
    doc = update(doc, { patchCallback: (p, info) => ((patches = p), (patchInfo = info)) });
    if (patches.length && patchInfo) for (const listener of listeners) listener({ handle, doc, patches, patchInfo });
    return before;
  };
  const handle: DocHandle<Text> = {
    doc: () => doc,
    change: (fn) =>
      outbox.push(
        A.getChanges(
          apply((d, options) => A.change(d, options, fn)),
          doc,
        ),
      ),
    on: (_, listener) => void listeners.add(listener),
    off: (_, listener) => void listeners.delete(listener),
  };
  const content = pmDocFromSpans(basicSchemaAdapter, A.spans(doc, path));
  const view = new EditorView(document.createElement("div"), {
    state: EditorState.create({ doc: content, plugins: [history(), syncPlugin({ adapter: basicSchemaAdapter, handle, path })] }),
  });
  const receive = (changes: A.Change[]) => void apply((d, options) => A.applyChanges(d, changes, options)[0]);
  return { view, outbox, receive, held: () => pmDocFromSpans(basicSchemaAdapter, A.spans(doc, path)) };
}

test.fails("changes that arrive together are drawn (upstream bug)", () => {
  const [ada, bob] = [peer(), peer()];
  // Bob bolds " two", while Ada types in the list, deletes "ne two" and bolds what is left.
  bob.view.dispatch(bob.view.state.tr.addMark(4, 8, schema.marks.strong!.create()));
  ada.view.dispatch(ada.view.state.tr.insertText("a", 14));
  ada.view.dispatch(ada.view.state.tr.delete(2, 8));
  ada.view.dispatch(ada.view.state.tr.addMark(1, 2, schema.marks.strong!.create()));
  // Ada's three changes reach Bob in one message.
  bob.receive(ada.outbox.splice(0).flat());
  expect(bob.view.state.doc.toJSON()).toEqual(bob.held().toJSON());
});
