import { basicSetup } from "@editor-components/basic";
import { createState, union } from "@editor-components/core";
import { dispatchTransaction } from "@editor-components/core/binding";
import { EditorView } from "prosemirror-view";
import { afterEach, beforeAll, expect, test } from "vitest";
import { addAttachments, attachmentsOf, connectComposer, composer } from "../src";

beforeAll(() => {
  URL.createObjectURL = () => "blob:x";
  URL.revokeObjectURL = () => {};
});
const views: EditorView[] = [];
afterEach(() => {
  for (const v of views.splice(0)) v.destroy();
});
const flush = () => new Promise((resolve) => setTimeout(resolve, 5));
const mount = (state: EditorView["state"]) => {
  const place = document.createElement("div");
  document.body.append(place);
  const view = new EditorView(place, { state, dispatchTransaction });
  views.push(view);
  return view;
};

// A box remounted (popover closed and reopened under one Editor.Provider) while a file uploads:
// the old view aborts the upload on destroy, and the new one adopts the file but never starts it
// again, so the attachment stays "uploading" and the message can never be sent.
test("a box remounted mid-upload finishes (or restarts) the upload", async () => {
  const first = mount(createState(union(composer({ attachments: true }), basicSetup())));
  connectComposer(first, { upload: () => new Promise(() => {}) }); // never settles in the first view
  addAttachments([new File(["hi"], "a.txt", { type: "text/plain" })])(first.state, first.dispatch);
  await flush();
  expect(attachmentsOf(first.state)[0]?.status).toBe("uploading");
  const state = first.state;
  first.destroy();

  const second = mount(state);
  let uploads = 0;
  connectComposer(second, {
    upload: async () => {
      uploads++;
      return { src: "https://x/a.txt" };
    },
  });
  await flush();
  expect(uploads).toBe(1);
  expect(attachmentsOf(second.state)[0]?.status).toBe("done");
});
