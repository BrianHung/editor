import { basicSetup } from "@editor-components/basic";
import { createState, union } from "@editor-components/core";
import { dispatchTransaction } from "@editor-components/core/binding";
import { EditorView } from "prosemirror-view";
import { afterEach, beforeAll, expect, test } from "vitest";
import { addAttachments, attachmentFilesOf, attachmentsOf, connectComposer, composer, type SentMessage } from "../src";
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

// A box remounted on its state (Editor.Content in a popover that closes and opens under one
// Editor.Provider) takes the files its tray shows, though an upload's news has replaced each
// attachment since it was attached.
test("a box remounted on its state still holds, and sends, the files its tray shows", async () => {
  const first = mount(createState(union(composer({ attachments: true }), basicSetup())));
  addAttachments([new File(["hi"], "a.txt", { type: "text/plain" })])(first.state, first.dispatch);
  await flush();
  const [attachment] = attachmentsOf(first.state);
  expect(attachment?.status).toBe("done");
  const state = first.state;
  first.destroy();

  const second = mount(state);
  const sent: SentMessage[] = [];
  connectComposer(second, { onSend: (message) => void sent.push(message) });
  expect.soft(attachmentFilesOf(second)?.get(attachment!.id)?.file.name).toBe("a.txt");
  sendMessage(second.state, second.dispatch, second);
  await flush();
  expect(sent[0]?.attachments.map((a) => a.name)).toEqual(["a.txt"]);
});
