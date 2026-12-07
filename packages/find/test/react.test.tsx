import { union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/extensions/basic";
import { Editor, useEditorView } from "@editor-components/react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { openFind } from "@editor-components/find";
import type { EditorView } from "prosemirror-view";
import { afterEach, expect, test } from "vitest";
import { defineFind } from "../src";
import { Find, useFind } from "../src/react";

afterEach(cleanup);

let view: EditorView;
function Probe() {
  const mounted = useEditorView();
  if (mounted) view = mounted;
  return null;
}

function Bar() {
  return (
    <Find.Root value={useFind()}>
      <Find.Input />
      <Find.Count data-testid="count" />
      <Find.Previous>Up</Find.Previous>
      <Find.Next>Down</Find.Next>
      <Find.Toggle option="caseSensitive">Aa</Find.Toggle>
      <Find.ReplaceInput />
      <Find.ReplaceAll>All</Find.ReplaceAll>
    </Find.Root>
  );
}

test("the find bar: typing finds, Enter and Shift-Enter move, options toggle, Escape gives the text focus", async () => {
  render(
    <Editor.Root extension={union(defineBasicExtension(), defineFind())} defaultContent="<p>Tea, tea and more TEA</p>">
      <Probe />
      <Editor.Content />
      <Bar />
    </Editor.Root>,
  );
  await act(async () => {});
  await act(async () => void openFind()(view.state, view.dispatch));
  const input = screen.getByRole<HTMLInputElement>("searchbox", { name: "Find" });
  expect(document.activeElement).toBe(input);
  expect(screen.getByRole("search")).toBeTruthy();

  await act(async () => void fireEvent.change(input, { target: { value: "tea" } }));
  expect(screen.getByTestId("count").textContent).toBe("1 of 3");
  await act(async () => void fireEvent.keyDown(input, { key: "Enter" }));
  expect(screen.getByTestId("count").textContent).toBe("2 of 3");
  await act(async () => void fireEvent.keyDown(input, { key: "Enter", shiftKey: true }));
  await act(async () => void fireEvent.keyDown(input, { key: "Enter", shiftKey: true }));
  expect(screen.getByTestId("count").textContent).toBe("3 of 3");

  const toggle = screen.getByRole("button", { name: "Match case" });
  await act(async () => void fireEvent.click(toggle));
  expect(toggle.getAttribute("aria-pressed")).toBe("true");
  expect(screen.getByTestId("count").textContent).toBe("1 of 1");

  await act(async () => void fireEvent.change(screen.getByRole("textbox", { name: "Replace" }), { target: { value: "coffee" } }));
  await act(async () => void fireEvent.click(screen.getByRole("button", { name: "Replace all" })));
  expect(view.state.doc.textContent).toBe("Tea, coffee and more TEA");
  expect(screen.getByTestId("count").textContent).toBe("No results");

  await act(async () => void fireEvent.keyDown(input, { key: "Escape" }));
  expect(document.activeElement).toBe(view.dom);
  expect(input.value).toBe("tea");
});
