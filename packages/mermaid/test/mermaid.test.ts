import { union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/extensions/basic";
import { getHTML } from "@editor-components/core";
import { setup } from "@editor-components/test-utils";
import { afterEach, describe, expect, test } from "vitest";
import { codePreviewOf, defineMermaid, renderMermaid, setCodePreview, zoomDiagram } from "../src";
import { diagramImage } from "../src/image";

let current: ReturnType<typeof setup> | undefined;
afterEach(() => current?.destroy());

describe("a Mermaid code block", () => {
  test("shows code and diagram by default, keeps the mode it is set to in its HTML, and only Mermaid blocks have one", () => {
    current = setup(
      union(defineBasicExtension(), defineMermaid()),
      '<pre data-language="mermaid"><code>graph TD; A--&gt;B</code></pre><pre data-language="ts"><code>x</code></pre>',
    );
    const { view, run } = current;
    expect(codePreviewOf(view.state.doc.child(0))).toBe("split");
    expect(codePreviewOf(view.state.doc.child(1))).toBeNull();
    expect(run(setCodePreview("preview", 0))).toBe(true);
    expect(codePreviewOf(view.state.doc.child(0))).toBe("preview");
    expect(getHTML(view.state.doc)).toContain('data-preview="preview"');
    expect(run(setCodePreview("preview", view.state.doc.child(0).nodeSize))).toBe(false);
    expect(view.state.doc.child(1).attrs.preview).toBeNull();
    // Without a position, the block the cursor is in.
    current.select(3);
    expect(run(setCodePreview("code"))).toBe(true);
    expect(codePreviewOf(view.state.doc.child(0))).toBe("code");
  });

  test("an empty diagram or one Mermaid can't read gives an error, not a throw", async () => {
    expect(await renderMermaid("  ")).toEqual({ error: "Empty diagram" });
    const failing = { default: { initialize() {}, render: () => Promise.reject(new Error("Parse error on line 1")) } };
    expect(await renderMermaid("graph ???", { load: async () => failing })).toEqual({ error: "Parse error on line 1" });
  });

  test("an expanded diagram zooms by halves from 50% to 400%, and saves as its SVG at its own size", async () => {
    expect([zoomDiagram(1, 1), zoomDiagram(1, -1), zoomDiagram(0.5, -1), zoomDiagram(4, 1)]).toEqual([1.5, 0.5, 0.5, 4]);
    const host = document.createElement("div");
    host.innerHTML = '<svg viewBox="0 0 120 40" style="max-width: 120px"><text>A</text></svg>';
    const file = await diagramImage(host.querySelector("svg")!);
    expect(file.type).toBe("image/svg+xml");
    const text = await new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.readAsText(file);
    });
    expect(text).toMatch(/^<svg[^>]* width="120" height="40"/);
  });
});
