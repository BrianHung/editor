// @vitest-environment node
import { basicSetup } from "@editor-components/basic";
import { renderToString } from "react-dom/server";
import { expect, test } from "vitest";
import { Editor } from "../src";

const extension = basicSetup();

test("the README example renders on a server", () => {
  // the README's example renders on a server: HTML content is left for the browser, JSON is rendered
  const fromHTML = renderToString(
    <Editor.Root extensions={extension} defaultContent="<p>Hello</p>">
      <Editor.Content />
    </Editor.Root>,
  );
  expect(fromHTML).toContain('data-slot="editor-content"');
  expect(fromHTML).not.toContain("Hello");
  const json = { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Hello" }] }] };
  const fromJSON = renderToString(
    <Editor.Root extensions={extension} defaultContent={json}>
      <Editor.Content />
    </Editor.Root>,
  );
  expect(fromJSON).toContain("Hello");
});
