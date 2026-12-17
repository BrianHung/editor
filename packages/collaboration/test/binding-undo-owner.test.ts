import { basicSetup } from "@editor-components/basic";
import { createState, type EditorMode, type Extension, mode, parseContent, plugins, setMode, union } from "@editor-components/core";
import { dispatchTransaction } from "@editor-components/core/binding";
import { LoroDoc } from "loro-crdt";
import { type LoroDocType, LoroUndoPlugin, undo as loroUndo } from "loro-prosemirror";
import { EditorView } from "prosemirror-view";
import { afterEach, expect, test } from "vitest";
import { prosemirrorToYXmlFragment, undo as yUndo, yUndoPlugin } from "y-prosemirror";
import * as Y from "yjs";
import { loroSync } from "../src/loro";
import { yjsSync } from "../src/yjs";

// A binding draws its own undo manager's undo as it draws another peer's change. The undo is the
// editor's whose undo manager ran it, and nobody's to refuse once the shared document has it.

const views: EditorView[] = [];
afterEach(() => {
  for (const view of views.splice(0)) view.destroy();
});
const settle = () => new Promise((resolve) => setTimeout(resolve, 10));
const mount = (extension: Extension) => {
  const view = new EditorView(document.createElement("div"), { state: createState(extension), dispatchTransaction });
  views.push(view);
  return view;
};

/** A Y.Doc holding "Hello", and an editor of it in `mode`, with or without an undo manager. */
function yjs() {
  const fragment = new Y.Doc().getXmlFragment("pm");
  prosemirrorToYXmlFragment(parseContent(createState(basicSetup()).schema, "<p>Hello</p>"), fragment);
  const text = () =>
    fragment
      .toArray()
      .map((p) => (p instanceof Y.XmlElement ? p.toArray().join("") : ""))
      .join("");
  const editor = (editorMode: EditorMode, undo = false) =>
    mount(union(basicSetup(), mode({ mode: editorMode }), yjsSync(fragment), undo ? plugins.of(yUndoPlugin()) : union()));
  return { text, editor, undo: (view: EditorView) => yUndo(view.state) };
}

test("another editor's undo reaches a view-mode editor as remote", async () => {
  // another editor's undo on the same Y.Doc reaches an editor in view mode as a peer's change
  const { text, editor, undo } = yjs();
  const writer = editor("edit", true);
  const reader = editor("view");
  await settle();
  writer.dispatch(writer.state.tr.insertText(" world", 6));
  await settle();
  expect(reader.state.doc.textContent).toBe("Hello world");
  undo(writer);
  await settle();
  expect([text(), writer.state.doc.textContent, reader.state.doc.textContent]).toEqual(["Hello", "Hello", "Hello"]);
});

test.each([
  [
    "Yjs",
    async () => {
      const { text, editor, undo } = yjs();
      return { view: editor("edit", true), text, undo };
    },
  ],
  [
    "Loro",
    async () => {
      const doc: LoroDocType = new LoroDoc();
      const view = mount(union(basicSetup(), mode(), loroSync({ doc }), plugins.of(LoroUndoPlugin({ doc }))));
      await settle();
      // What another editor of the document loads.
      const text = () => {
        const fresh = new EditorView(document.createElement("div"), {
          state: createState(union(basicSetup(), loroSync({ doc }))),
          dispatchTransaction,
        });
        const content = fresh.state.doc.textContent;
        fresh.destroy();
        return content;
      };
      return { view, text, undo: (view: EditorView) => loroUndo(view.state, view.dispatch) };
    },
  ],
])("%s: an undo in comment mode keeps the editor in step", async (_name, make) => {
  // %s: an app's undo run in comment mode keeps the editor in step with the shared document
  const { view, text, undo } = await make();
  await settle();
  view.dispatch(view.state.tr.insertText("Hi", 1));
  await settle();
  setMode("comment")(view.state, view.dispatch);
  undo(view);
  await settle();
  // Loro's loads on a later tick.
  await settle();
  expect(view.state.doc.textContent).toBe(text());
  expect(view.state.doc.textContent).not.toContain("Hi");
});
