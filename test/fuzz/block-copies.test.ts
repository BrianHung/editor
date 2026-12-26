import { schema } from "prosemirror-schema-basic";
import { EditorState } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import { prosemirrorToYXmlFragment, undo as yUndo, yUndoPlugin, ySyncPlugin } from "y-prosemirror";
import { LoroDoc } from "loro-crdt";
import { LoroSyncPlugin, LoroUndoPlugin, undo as lUndo, updateLoroToPmState } from "loro-prosemirror";
import * as Y from "yjs";
import { expect, test } from "vitest";

// docs/upstream/prosemirror-bindings-block-copies.md, with nothing of ours: y-prosemirror and
// loro-prosemirror write a join or a split as text copied to another block and deleted where it was,
// so edits made at once can leave text twice. The collaboration fuzz's SEED=248 and SEED=357 at
// FUZZ_RUNS=1000, shrunk; each turns red when a release fixes it.
const p = (t: string) => schema.node("paragraph", null, t ? [schema.text(t)] : []);
const start = schema.node("doc", null, [p("x"), p("y"), p("z0z")]);
const tick = () => new Promise((r) => setTimeout(r, 0));

test.fails("y-prosemirror: an undone join doubles its text", async () => {
  // y-prosemirror: a join undone while another peer joins the block elsewhere leaves its text twice
  const seed = new Y.Doc();
  prosemirrorToYXmlFragment(start, seed.getXmlFragment("pm"));
  const docs = [new Y.Doc(), new Y.Doc()];
  for (const d of docs) Y.applyUpdate(d, Y.encodeStateAsUpdate(seed));
  const views = docs.map(
    (d) =>
      new EditorView(document.createElement("div"), { state: EditorState.create({ schema, plugins: [ySyncPlugin(d.getXmlFragment("pm")), yUndoPlugin()] }) }),
  );
  await tick();
  // A: join z0z into y. B: delete y, joining z0z into x.
  views[0]!.dispatch(views[0]!.state.tr.delete(5, 7));
  await tick();
  yUndo(views[0]!.state);
  await tick();
  views[1]!.dispatch(views[1]!.state.tr.delete(2, 7));
  Y.applyUpdate(docs[0]!, Y.encodeStateAsUpdate(docs[1]!));
  Y.applyUpdate(docs[1]!, Y.encodeStateAsUpdate(docs[0]!));
  await tick();
  expect(views[0]!.state.doc.textContent).toBe("xz0z");
});

test.fails("loro-prosemirror: an undone join doubles its text", async () => {
  // loro-prosemirror: a join undone while another peer joins the block elsewhere leaves its text twice
  const seed = new LoroDoc();
  updateLoroToPmState(seed as never, new Map(), EditorState.create({ doc: start }));
  seed.commit();
  const docs = [new LoroDoc(), new LoroDoc()];
  for (const d of docs) d.import(seed.export({ mode: "snapshot" }));
  const views = docs.map(
    (d) =>
      new EditorView(document.createElement("div"), {
        state: EditorState.create({ schema, plugins: [LoroSyncPlugin({ doc: d as never }), LoroUndoPlugin({ doc: d as never })] }),
      }),
  );
  await tick();
  views[0]!.dispatch(views[0]!.state.tr.delete(5, 7));
  await tick();
  lUndo(views[0]!.state, views[0]!.dispatch);
  await tick();
  views[1]!.dispatch(views[1]!.state.tr.delete(2, 7));
  await tick();
  docs[0]!.import(docs[1]!.export({ mode: "update" }));
  docs[1]!.import(docs[0]!.export({ mode: "update" }));
  await tick();
  expect(views[0]!.state.doc.textContent).toBe("xz0z");
});

test.fails("y-prosemirror: an image at a split doubles the tail", async () => {
  // y-prosemirror: an image put in where another peer splits the line leaves the text after it twice
  const seed = new Y.Doc();
  prosemirrorToYXmlFragment(start, seed.getXmlFragment("pm"));
  const docs = [new Y.Doc(), new Y.Doc()];
  for (const d of docs) Y.applyUpdate(d, Y.encodeStateAsUpdate(seed));
  const views = docs.map(
    (d) => new EditorView(document.createElement("div"), { state: EditorState.create({ schema, plugins: [ySyncPlugin(d.getXmlFragment("pm"))] }) }),
  );
  await tick();
  views[0]!.dispatch(views[0]!.state.tr.split(9));
  views[1]!.dispatch(views[1]!.state.tr.insert(9, schema.nodes.image!.create({ src: "s" })));
  Y.applyUpdate(docs[0]!, Y.encodeStateAsUpdate(docs[1]!));
  Y.applyUpdate(docs[1]!, Y.encodeStateAsUpdate(docs[0]!));
  await tick();
  expect(views[0]!.state.doc.textContent).toBe("xyz0z");
});
