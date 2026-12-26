import { docOf } from "@editor-components/test-utils";
import { basicSetup } from "@editor-components/basic";
import { Editor, rangeAnchor, useEditorState, useEditorView, useEffectListener } from "@editor-components/react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { markSource } from "@editor-components/core";
import { TextSelection } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { afterEach, expect, test } from "vitest";
import { comments, commentsOf } from "../src";

afterEach(cleanup);

let view!: EditorView;
const opened: string[] = [];
function Margin() {
  view = useEditorView() ?? view;
  const { comments: list, active } = useEditorState(commentsOf);
  useEffectListener(comments.threadOpened, (id) => opened.push(id));
  return (
    <ul aria-label="Comments">
      {list.map((c) => (
        <li key={c.id} aria-current={c.id === active || undefined} data-anchored={String(rangeAnchor(view, c).contextElement === view.dom)}>
          {c.id}
        </li>
      ))}
    </ul>
  );
}

function setup() {
  render(
    <Editor.Root extensions={[basicSetup(), comments()]} defaultContent={docOf(basicSetup(), ({ doc, p }) => doc(p("hello world")))}>
      <Editor.Content />
      <Margin />
    </Editor.Root>,
  );
}

test("commentsOf lists the anchors and the active one", async () => {
  // a reader lists the anchors, anchored by rangeAnchor, and follows the active one and removal
  setup();
  await act(async () => {});
  await act(async () => void comments.add("a", { from: 7, to: 12 })(view.state, view.dispatch));
  const item = screen.getByRole("listitem");
  expect(item.textContent).toBe("a");
  expect(item.dataset.anchored).toBe("true");

  await act(async () => void comments.setActive("a")(view.state, view.dispatch));
  expect(screen.getByRole("listitem").getAttribute("aria-current")).toBe("true");
  expect(document.querySelector("[data-comment][data-active]")?.textContent).toBe("world");

  await act(async () => void comments.remove("a")(view.state, view.dispatch));
  expect(screen.queryByRole("listitem")).toBeNull();
});

test("arrowing into a comment activates it; Alt-Enter opens it", async () => {
  // keyboard alone: the arrow key moves the cursor into the comment, which becomes active; Alt-Enter opens its thread; arrowing out makes none active
  setup();
  await act(async () => {});
  await act(async () => void comments.add("a", { from: 7, to: 12 })(view.state, view.dispatch));
  // The cursor just before "world"; the view has no layout here, so the arrow's move is the key's own transaction.
  await act(async () => void view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 6))));
  const press = (key: string, init: KeyboardEventInit = {}) => act(async () => void fireEvent.keyDown(view.dom, { key, ...init }));
  // jsdom moves no caret for an arrow key: this is the selection the view reads after one, made by the key.
  const arrow = (pos: number) =>
    act(async () => void view.dispatch(markSource(view.state.tr.setSelection(TextSelection.create(view.state.doc, pos)), { reason: "keyboard" })));
  await arrow(8);
  expect(commentsOf(view.state).active).toBe("a");
  expect(screen.getByRole("listitem").getAttribute("aria-current")).toBe("true");

  await press("Enter", { altKey: true });
  expect(opened).toEqual(["a"]);

  await act(async () => void view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 1))));
  await arrow(2);
  expect(commentsOf(view.state).active).toBeNull();
});
