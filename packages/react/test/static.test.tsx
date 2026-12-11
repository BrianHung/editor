import { defineBasicExtension } from "@editor-components/extensions/basic";
import { cleanup, render } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { afterEach, expect, test } from "vitest";
import { Editor, useEditable, useEditorView, useMode } from "../src";

afterEach(cleanup);

const extension = defineBasicExtension();
const doc = (...texts: string[]) => ({ type: "doc", content: texts.map((text) => ({ type: "paragraph", content: [{ type: "text", text }] })) });

function Probe() {
  return <output data-editable={String(useEditable())} data-mode={useMode()} data-view={String(useEditorView())} />;
}

test("Editor.Static draws a document with no view, read-only to its parts, and on a server", () => {
  const { container } = render(
    <Editor.Static extension={extension} content={doc("One", "Two")}>
      <Editor.Content />
      <Probe />
    </Editor.Static>,
  );
  const text = container.querySelector("[data-slot=editor-content]");
  expect(text?.textContent).toBe("OneTwo");
  expect(text?.getAttribute("role")).toBeNull();
  expect(container.querySelector("output")?.dataset).toMatchObject({ editable: "false", mode: "view", view: "null" });
  expect(
    renderToString(
      <Editor.Static extension={extension} content={doc("Served")}>
        <Editor.Content />
      </Editor.Static>,
    ),
  ).toContain(">Served</p>");
});

test("Editor.Static draws a new document as the difference: unchanged blocks keep their elements", () => {
  const { container, rerender } = render(
    <Editor.Static extension={extension} content={doc("One", "Two")}>
      <Editor.Content />
    </Editor.Static>,
  );
  const [one, two] = container.querySelectorAll("p");
  rerender(
    <Editor.Static extension={extension} content={doc("One", "Two, longer", "Three")}>
      <Editor.Content />
    </Editor.Static>,
  );
  const after = container.querySelectorAll("p");
  expect(after).toHaveLength(3);
  expect(after[0]).toBe(one);
  expect(after[1]).toBe(two);
  expect(after[1]?.textContent).toBe("Two, longer");
});
