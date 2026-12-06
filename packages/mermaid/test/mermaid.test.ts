import { union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/extensions";
import { getHTML } from "@editor-components/core";
import { setup } from "@editor-components/test-utils";
import { afterEach, describe, expect, test } from "vitest";
import { codePreviewOf, defineMermaid, renderMermaid, setCodePreview } from "../src";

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
  });

  test("an empty diagram or one Mermaid can't read gives an error, not a throw", async () => {
    expect(await renderMermaid("  ")).toEqual({ error: "Empty diagram" });
    const failing = { default: { initialize() {}, render: () => Promise.reject(new Error("Parse error on line 1")) } };
    expect(await renderMermaid("graph ???", { load: async () => failing })).toEqual({ error: "Parse error on line 1" });
  });
});
