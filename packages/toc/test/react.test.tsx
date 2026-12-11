import { union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/extensions/basic";
import { Editor, useEditorView } from "@editor-components/react";
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import type { EditorView } from "prosemirror-view";
import { afterEach, expect, test, vi } from "vitest";
import { defineTableOfContents } from "../src";
import { defineTableOfContentsViews } from "../src/react";

afterEach(cleanup);

const extension = union(defineBasicExtension(), defineTableOfContents(), defineTableOfContentsViews());

let view: EditorView;
function Probe() {
  const mounted = useEditorView();
  if (mounted) view = mounted;
  return null;
}

async function mount(content: string, ext = extension) {
  const result = render(
    <Editor.Root extension={ext} defaultContent={content}>
      <Probe />
      <Editor.Content />
    </Editor.Root>,
  );
  await act(async () => {});
  return result;
}

const links = (container: HTMLElement) => [...container.querySelectorAll<HTMLElement>("[data-slot=toc-link]")];

test("the block lists the headings as links, indented by depth, and follows edits", async () => {
  const { container, getByRole } = await mount("<nav data-node='table_of_contents'></nav><h2>Goals</h2><h3>Detail</h3><p>Body</p>");
  expect(getByRole("navigation", { name: "Table of contents" })).toBeTruthy();
  // Each link's words in a span of their own, which styles.css indents and underlines.
  expect(links(container).map((a) => a.querySelector("[data-slot=toc-link-text]")?.textContent)).toEqual(["Goals", "Detail"]);
  expect(links(container).map((a) => [a.textContent, a.style.getPropertyValue("--editor-toc-depth")])).toEqual([
    ["Goals", "0"],
    ["Detail", "1"],
  ]);

  await act(async () => view.dispatch(view.state.tr.insertText("Our ", 2)));
  expect(links(container)[0]!.textContent).toBe("Our Goals");
});

test("clicking a link scrolls to its heading and marks it, without selecting the block", async () => {
  const scroll = vi.fn();
  window.scrollBy = scroll as typeof window.scrollBy;
  const { container } = await mount("<nav data-node='table_of_contents'></nav><p>Intro</p><h1>Plan</h1>");
  await act(async () => {
    fireEvent.mouseDown(links(container)[0]!);
    fireEvent.click(links(container)[0]!);
  });
  expect(scroll).toHaveBeenCalledTimes(1);
  expect(view.state.selection.$from.parent.textContent).toBe("Plan");
  expect(container.querySelector("[data-toc-target]")?.textContent).toBe("Plan");
});

test("with no headings it says how to make one", async () => {
  const { container } = await mount("<nav data-node='table_of_contents'></nav><p>Body</p>");
  expect(container.querySelector("[data-node=table_of_contents]")?.hasAttribute("data-empty")).toBe(true);
  expect(container.querySelector("[data-slot=toc-empty]")?.textContent).toBe("Add headings to create a table of contents.");
});

test("a filter leaves headings out of the list, and keeps it the same array while typing", async () => {
  const titled = union(defineBasicExtension(), defineTableOfContents(), defineTableOfContentsViews({ filter: (heading) => heading.level > 1 }));
  const { container } = await mount("<h1>Title</h1><nav data-node='table_of_contents'></nav><h2>Goals</h2><p>Body</p>", titled);
  expect(links(container).map((a) => [a.textContent, a.style.getPropertyValue("--editor-toc-depth")])).toEqual([["Goals", "0"]]);
  const before = links(container)[0];
  await act(async () => view.dispatch(view.state.tr.insertText("My ", 1)));
  expect(links(container)[0]).toBe(before);
  await act(async () => view.dispatch(view.state.tr.setNodeAttribute(0, "level", 2)));
  expect(links(container).map((a) => a.textContent)).toEqual(["My Title", "Goals"]);
  expect(() => defineTableOfContentsViews({ component: () => null, filter: () => true })).toThrow();
});
