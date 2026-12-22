import { stateOf } from "@editor-components/test-utils";
// @vitest-environment jsdom
import { EditorView } from "prosemirror-view";
import { expect, test } from "vitest";
import { nodeSpecs } from "../src";
import { readMutations } from "../src/binding";

const extension = nodeSpecs.of({ doc: { content: "paragraph+" }, paragraph: { content: "text*", toDOM: () => ["p", 0] }, text: {} });

/** A view whose own observer is off, as one whose DOM a binding draws, and an edit to its text it didn't see. */
function edited() {
  const view = new EditorView(document.body.appendChild(document.createElement("div")), { state: stateOf(extension, ({ doc, p }) => doc(p("hello"))) });
  const dispatched: unknown[] = [];
  view.setProps({ dispatchTransaction: (tr) => void dispatched.push(tr) });
  const observer = new MutationObserver(() => {});
  observer.observe(view.dom, { childList: true, characterData: true, characterDataOldValue: true, subtree: true });
  const text = view.dom.querySelector("p")?.firstChild;
  if (text) text.nodeValue = "hello!";
  const mutations = observer.takeRecords();
  observer.disconnect();
  return { view, dispatched, mutations };
}

test("unobserved edits are read into held transactions", () => {
  // an edit the view didn't observe is read into transactions that are held, not dispatched
  const { view, dispatched, mutations } = edited();
  const read = readMutations(view, mutations);
  expect(read?.map((tr) => tr.doc.textContent)).toEqual(["hello!"]);
  expect(dispatched).toEqual([]);
  expect(view.state.doc.textContent).toBe("hello");
  view.destroy();
});

test("a view with readDOMChange is read through it", () => {
  const { view, dispatched, mutations } = edited();
  const given: (readonly MutationRecord[])[] = [];
  Object.assign(view, {
    readDOMChange(records: readonly MutationRecord[]) {
      given.push(records);
      view.dispatch(view.state.tr.insertText("!"));
    },
  });
  const read = readMutations(view, mutations);
  expect(given).toEqual([mutations]);
  expect(read).toHaveLength(1);
  expect(dispatched).toEqual([]);
  view.destroy();
});
