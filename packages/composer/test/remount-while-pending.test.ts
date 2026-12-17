import { basicSetup } from "@editor-components/basic";
import { createState, union } from "@editor-components/core";
import { dispatchTransaction } from "@editor-components/core/binding";
import { EditorView } from "prosemirror-view";
import { afterEach, expect, test } from "vitest";
import { canSend, connectComposer, composer, isSending, sendMessage } from "../src";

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

// A box in a popover that closes as it sends (an "Ask AI" box), its state kept by Editor.Provider:
// the first view is destroyed before onSend settles, so its settle is dropped (`view.isDestroyed`),
// and the view mounted next on the same state never hears that the send settled. `pending` stays
// set for good: nothing can be sent from the box again.
test("a box remounted while its send is pending can send again once it settles", async () => {
  let resolve!: () => void;
  const first = mount(createState(union(composer(), basicSetup())));
  connectComposer(first, { onSend: () => new Promise<void>((r) => (resolve = r)) });
  first.dispatch(first.state.tr.insertText("hello"));
  sendMessage(first.state, first.dispatch, first);
  await flush();
  expect(isSending(first.state)).toBe(true);
  const state = first.state;
  first.destroy();
  resolve();
  await flush();

  const second = mount(state);
  connectComposer(second, { onSend: () => {} });
  await flush();
  second.dispatch(second.state.tr.insertText("again"));
  expect(isSending(second.state)).toBe(false);
  expect(canSend(second.state)).toBe(true);
});
