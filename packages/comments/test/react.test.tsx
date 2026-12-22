import { docOf } from "@editor-components/test-utils";
import { union } from "@editor-components/core";
import { basicSetup } from "@editor-components/basic";
import { Editor, useEditorView } from "@editor-components/react";
import { act, cleanup, render, screen } from "@testing-library/react";
import type { EditorView } from "prosemirror-view";
import { afterEach, expect, test } from "vitest";
import { comments } from "../src";
import { type UseComments, useComments } from "../src/react";

afterEach(cleanup);

let view!: EditorView;
let hook!: UseComments;
function Margin() {
  view = useEditorView() ?? view;
  hook = useComments();
  return (
    <ul aria-label="Comments">
      {hook.comments.map((c) => (
        <li key={c.id} aria-current={c.id === hook.active || undefined}>
          {c.id}
        </li>
      ))}
    </ul>
  );
}

test("useComments lists anchors with boxes and the active one", async () => {
  // useComments lists the anchors with a box to position against, and follows the active one
  render(
    <Editor.Root extension={union(basicSetup(), comments())} defaultContent={docOf(basicSetup(), ({ doc, p }) => doc(p("hello world")))}>
      <Editor.Content />
      <Margin />
    </Editor.Root>,
  );
  await act(async () => {});
  await act(async () => void comments.add("a", { from: 7, to: 12 })(view.state, view.dispatch));
  expect(screen.getByRole("listitem").textContent).toBe("a");
  expect(hook.comments[0]!.anchor?.contextElement).toBe(view.dom);

  await act(async () => hook.setActive("a"));
  expect(screen.getByRole("listitem").getAttribute("aria-current")).toBe("true");
  expect(document.querySelector("[data-comment][data-active]")?.textContent).toBe("world");

  await act(async () => hook.remove("a"));
  expect(screen.queryByRole("listitem")).toBeNull();
});
