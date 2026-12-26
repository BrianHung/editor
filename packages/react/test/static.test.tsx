import { basicSetup } from "@editor-components/basic";
import { nodeSpecs, Prec } from "@editor-components/core";
import { cleanup, render } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { afterEach, expect, test } from "vitest";
import { mode, modeOf } from "@editor-components/core";
import { Editor, useEditorState, useEditorView } from "../src";

afterEach(cleanup);

const extension = basicSetup();
const doc = (...texts: string[]) => ({ type: "doc", content: texts.map((text) => ({ type: "paragraph", content: [{ type: "text", text }] })) });

function Probe() {
  return <output data-editable={String(useEditorState(mode.isEditable))} data-mode={useEditorState(modeOf)} data-view={String(useEditorView())} />;
}

test("Editor.Static draws read-only without a view", () => {
  // Editor.Static draws a document with no view, read-only to its parts, and on a server
  const { container } = render(
    <Editor.Static extensions={extension} content={doc("One", "Two")}>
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
      <Editor.Static extensions={extension} content={doc("Served")}>
        <Editor.Content />
      </Editor.Static>,
    ),
  ).toContain(">Served</p>");
});

test("Editor.Static keeps unchanged blocks' elements", () => {
  // Editor.Static draws a new document as the difference: unchanged blocks keep their elements
  const { container, rerender } = render(
    <Editor.Static extensions={extension} content={doc("One", "Two")}>
      <Editor.Content />
    </Editor.Static>,
  );
  const [one, two] = container.querySelectorAll("p");
  rerender(
    <Editor.Static extensions={extension} content={doc("One", "Two, longer", "Three")}>
      <Editor.Content />
    </Editor.Static>,
  );
  const after = container.querySelectorAll("p");
  expect(after).toHaveLength(3);
  expect(after[0]).toBe(one);
  expect(after[1]).toBe(two);
  expect(after[1]?.textContent).toBe("Two, longer");
});

function Wide() {
  return <output>{String(useEditorState((state) => state.doc.attrs.wide))}</output>;
}

test("Editor.Static redraws for doc attribute changes", () => {
  // Editor.Static draws a new document whose only change is the document's own attributes, as with its content too
  // A page's settings are the doc node's attributes.
  const page = [Prec.high(nodeSpecs.of({ doc: { content: "block+", attrs: { wide: { default: false } } } })), basicSetup()];
  const draw = (content: Record<string, unknown>) => (
    <Editor.Static extensions={page} content={content}>
      <Wide />
    </Editor.Static>
  );
  const { container, rerender } = render(draw(doc("One")));
  expect(container.querySelector("output")?.textContent).toBe("false");
  rerender(draw({ ...doc("One"), attrs: { wide: true } }));
  expect(container.querySelector("output")?.textContent).toBe("true");
  rerender(draw({ ...doc("Two"), attrs: { wide: false } }));
  expect(container.querySelector("output")?.textContent).toBe("false");
});
