// @vitest-environment node
import { basicSetup } from "@editor-components/basic";
import { renderToString } from "react-dom/server";
import { expect, test } from "vitest";
import { Editor } from "../src";

const extension = basicSetup();

test("the README example renders its content on a server", () => {
  // the README's example renders its content on a server, from HTML as from JSON
  const fromHTML = renderToString(
    <Editor.Root extensions={extension} defaultContent="<h2>Plan</h2><ul><li><p>Hello</p></li></ul>">
      <Editor.Content />
    </Editor.Root>,
  );
  expect(fromHTML).toContain('data-slot="editor-content"');
  expect(fromHTML).toMatch(/<h2[^>]*>Plan<\/h2>/);
  expect(fromHTML).toMatch(/<li[^>]*>.*Hello/);
  const json = { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Hello" }] }] };
  const fromJSON = renderToString(
    <Editor.Root extensions={extension} defaultContent={json}>
      <Editor.Content />
    </Editor.Root>,
  );
  expect(fromJSON).toContain("Hello");
});
