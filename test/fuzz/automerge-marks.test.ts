import * as A from "@automerge/automerge";
import { basicSchemaAdapter, type DocHandle, pmDocFromSpans, pmNodeToSpans, syncPlugin } from "@automerge/prosemirror";
import { toggleMark } from "prosemirror-commands";
import { history, redo, undo } from "prosemirror-history";
import { EditorState, TextSelection } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import { expect, test } from "vitest";

// docs/upstream/automerge-prosemirror-marks.md, with nothing of ours: three editors on
// @automerge/prosemirror's syncPlugin, prosemirror-history and toggleMark. A strong mark toggled
// while two others' typing in its block is in flight leaves the editor drawing the text in another
// order than its own document holds. The collaboration fuzz's SEED=104, shrunk; it turns red when a
// release fixes it. automergeSync draws such a change from the replica.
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

test.fails("three Automerge peers keep a mark during typing", () => {
  // three Automerge peers keep a mark toggled while typing is in flight (upstream bug)
  const peers = [peer(), peer(), peer()];
  const network: { to: number; changes: A.Change[] }[] = [];
  const send = (from: number) => {
    for (const changes of peers[from]!.outbox.splice(0)) for (const to of [0, 1, 2]) if (to !== from) network.push({ to, changes });
  };
  const deliver = (i: number) => {
    const [{ to, changes }] = network.splice(i, 1) as [(typeof network)[0]];
    peers[to]!.receive(changes);
  };
  const [v0, v1, v2] = peers.map((p) => p.view) as [EditorView, EditorView, EditorView];
  v2.dispatch(v2.state.tr.insertText("ccc", 16));
  v2.dispatch(v2.state.tr.insertText("ccc", 17));
  v0.dispatch(v0.state.tr.insertText("aaa", 1));
  send(0);
  v1.dispatch(v1.state.tr.insertText("bbb", 8));
  deliver(0);
  undo(v0.state, v0.dispatch);
  v2.dispatch(v2.state.tr.insertText("c", 7));
  undo(v2.state, v2.dispatch);
  redo(v2.state, v2.dispatch);
  send(2);
  deliver(2);
  v0.dispatch(v0.state.tr.setSelection(TextSelection.create(v0.state.doc, 7, 8)));
  toggleMark(schema.marks.strong!)(v0.state, v0.dispatch);
  v1.dispatch(v1.state.tr.delete(9, 14));
  for (const from of [0, 1, 2]) send(from);
  while (network.length) deliver(network.length - 1);
  // Every replica converges; the editor drawing peer 0's shows its inserts elsewhere.
  for (const { view, held } of peers) expect(view.state.doc.toJSON()).toEqual(held().toJSON());
});
