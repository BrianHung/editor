import { defineBasicExtension } from "@editor-components/basic";
import { createState, dispatchTransaction, union } from "@editor-components/core";
import { EditorView } from "prosemirror-view";
import { afterEach, beforeAll, expect, test } from "vitest";
import { addAttachments, attachmentFilesOf, attachmentsOf, connectComposer, defineComposer, type SentMessage } from "../src";
import { sendMessage } from "../src";

beforeAll(() => {
  URL.createObjectURL = () => "blob:x";
  URL.revokeObjectURL = () => {};
});

const views: EditorView[] = [];
afterEach(() => {
  for (const v of views.splice(0)) v.destroy();
});
const flush = () => new Promise((resolve) => setTimeout(resolve));
const mount = (state: EditorView["state"]) => {
  const place = document.createElement("div");
  document.body.append(place);
  const view = new EditorView(place, { state, dispatchTransaction });
  views.push(view);
  return view;
};

// view.ts:168 keeps each attachment's File in a WeakMap keyed by the attachment object "for the view
// to take even from a state it is handed whole". But `uploaded` (view.ts:189) replaces the object
// with `{ ...a, ...news }`, which the WeakMap doesn't know, and a new view never syncs until the tray
// next changes. A box remounted on its state (Editor.Content in a popover that closes and opens under
// one Editor.Provider) then sends the message without the files the tray still shows.
test("a box remounted on its state still holds, and sends, the files its tray shows", async () => {
  const first = mount(createState(union(defineComposer({ attachments: true }), defineBasicExtension())));
  addAttachments([new File(["hi"], "a.txt", { type: "text/plain" })])(first.state, first.dispatch);
  await flush();
  const [attachment] = attachmentsOf(first.state);
  expect(attachment?.status).toBe("done");
  const state = first.state;
  first.destroy();

  const second = mount(state);
  const sent: SentMessage[] = [];
  connectComposer(second, { onSend: (message) => void sent.push(message) });
  // Observed: null — the new view has no file for the attachment its tray shows.
  expect.soft(attachmentFilesOf(second)?.get(attachment!.id)?.file.name).toBe("a.txt");
  sendMessage(second.state, second.dispatch, second);
  await flush();
  // Observed: [] — the message goes out without the file.
  expect(sent[0]?.attachments.map((a) => a.name)).toEqual(["a.txt"]);
});
