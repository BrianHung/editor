import { nodeSpecs, union } from "@editor-components/core";
import { htmlOf } from "@editor-components/core/serialize";
import { basicSetup } from "@editor-components/basic";
import { setup } from "@editor-components/test-utils";
import { afterEach, describe, expect, test, vi } from "vitest";
import { mermaid, renderMermaid } from "../src";
import { diagramImage } from "../src/image";

let current: ReturnType<typeof setup> | undefined;
afterEach(() => current?.destroy());

describe("a Mermaid code block", () => {
  test("code and diagram show by default; mode round-trips", () => {
    // shows code and diagram by default, keeps the mode it is set to in its HTML, and only Mermaid blocks have one
    current = setup(
      union(basicSetup(), mermaid()),
      '<pre data-language="mermaid"><code>graph TD; A--&gt;B</code></pre><pre data-language="ts"><code>x</code></pre>',
    );
    const { view, run } = current;
    expect(mermaid.codePreviewOf(view.state.doc.child(0))).toBe("split");
    expect(mermaid.codePreviewOf(view.state.doc.child(1))).toBeNull();
    expect(run(mermaid.setCodePreview("preview", 0))).toBe(true);
    expect(mermaid.codePreviewOf(view.state.doc.child(0))).toBe("preview");
    expect(htmlOf(view.state.doc)).toContain('data-preview="preview"');
    expect(run(mermaid.setCodePreview("preview", view.state.doc.child(0).nodeSize))).toBe(false);
    expect(view.state.doc.child(1).attrs.preview).toBeNull();
    // Without a position, the block the cursor is in.
    current.select(3);
    expect(run(mermaid.setCodePreview("code"))).toBe(true);
    expect(mermaid.codePreviewOf(view.state.doc.child(0))).toBe("code");
  });

  test("a captioned diagram's mode comes from its caption", () => {
    // a captioned diagram takes a mode from its caption or its figure's position; one it shows already fails, dispatching nothing
    current = setup(
      union(basicSetup(), mermaid()),
      '<figure data-node="code_figure"><pre data-language="mermaid"><code>graph TD</code></pre><figcaption>Flow</figcaption></figure>',
    );
    const { view, run } = current;
    const diagram = () => mermaid.codePreviewOf(view.state.doc.child(0).child(0));
    expect(run(mermaid.setCodePreview("preview", 0))).toBe(true);
    expect(diagram()).toBe("preview");
    // In the caption, after "Fl".
    current.select(view.state.doc.child(0).child(0).nodeSize + 4);
    expect(run(mermaid.setCodePreview("code"))).toBe(true);
    expect(diagram()).toBe("code");
    const before = view.state;
    expect(run(mermaid.setCodePreview("code"))).toBe(false);
    expect(view.state).toBe(before);
  });

  test("an unreadable diagram errors without throwing", async () => {
    expect(await renderMermaid("  ")).toEqual({ error: "Empty diagram" });
    const failing = { default: { initialize() {}, render: () => Promise.reject(new Error("Parse error on line 1")) } };
    expect(await renderMermaid("graph ???", { load: async () => failing })).toEqual({ error: "Parse error on line 1" });
  });

  test("an aborted waiting render never runs", async () => {
    // a render aborted while it waits its turn rejects with the signal's reason, and Mermaid never runs it
    const rendered: string[] = [];
    let release = () => {};
    const slow = new Promise<void>((resolve) => (release = resolve));
    const mermaid = {
      default: {
        initialize() {},
        async render(_id: string, text: string) {
          rendered.push(text);
          if (text === "first") await slow;
          return { svg: `<svg>${text}</svg>` };
        },
      },
    };
    const first = renderMermaid("first", { load: async () => mermaid });
    const controller = new AbortController();
    const second = renderMermaid("second", { load: async () => mermaid, signal: controller.signal });
    controller.abort(new Error("gone"));
    release();
    expect(await first).toEqual({ svg: "<svg>first</svg>" });
    await expect(second).rejects.toThrow("gone");
    expect(rendered).toEqual(["first"]);
  });

  test("each render gets its own id and cleans up failures", async () => {
    // each diagram renders under an id of its own, and the element a failed one leaves behind is removed, after an empty one too
    const ids: string[] = [];
    const failing = {
      default: {
        initialize() {},
        render(id: string) {
          ids.push(id);
          // As Mermaid does: it measures in an element `d` + id, and leaves it when the diagram fails.
          const left = document.createElement("div");
          left.id = `d${id}`;
          document.body.append(left);
          return Promise.reject(new Error("Parse error"));
        },
      },
    };
    await renderMermaid("graph A", { load: async () => failing });
    await renderMermaid("");
    await renderMermaid("graph B", { load: async () => failing });
    expect(new Set(ids).size).toBe(2);
    for (const id of ids) expect(document.getElementById(`d${id}`)).toBeNull();
  });

  test("only a code_block, the node that has a preview, takes one", () => {
    const snippet = nodeSpecs.of({
      snippet: {
        content: "text*",
        group: "block",
        code: true,
        attrs: { language: { default: "mermaid" } },
        parseDOM: [{ tag: "samp" }],
        toDOM: () => ["samp", 0],
      },
    });
    current = setup(union(basicSetup(), mermaid(), snippet), "<samp>graph TD</samp>");
    expect(mermaid.codePreviewOf(current.view.state.doc.child(0))).toBeNull();
    expect(current.run(mermaid.setCodePreview("code", 0))).toBe(false);
  });

  test("without mermaid, setting a preview fails", () => {
    // without mermaid, a Mermaid code block has no preview to set: setting one fails and dispatches nothing
    current = setup(basicSetup(), '<pre data-language="mermaid"><code>graph TD</code></pre>');
    expect(mermaid.setCodePreview("code", 0)(current.view.state, () => expect.unreachable())).toBe(false);
  });

  test("an expanded diagram zooms 50–400% and saves SVG", async () => {
    // an expanded diagram zooms by halves from 50% to 400%, and saves as its SVG at its own size
    expect([mermaid.zoom(1, 1), mermaid.zoom(1, -1), mermaid.zoom(0.5, -1), mermaid.zoom(4, 1)]).toEqual([1.5, 0.5, 0.5, 4]);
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

test("the editor owns its last download's file", async () => {
  // the editor owns its downloaded file: the next download revokes the last one's URL, and destroying the editor revokes its own
  current = setup(union(basicSetup(), mermaid()), "<p>x</p>");
  const made: string[] = [];
  const revoked: string[] = [];
  vi.stubGlobal(
    "URL",
    class extends URL {
      static override createObjectURL = () => `blob:${made.push(made.length)}`;
      static override revokeObjectURL = (url: string) => void revoked.push(url);
    },
  );
  // jsdom navigates on a link's click, which it doesn't implement.
  const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 10 10");
  await mermaid.download(current.view, svg);
  await mermaid.download(current.view, svg);
  expect(revoked).toEqual(["blob:1"]);
  current.destroy();
  current = undefined;
  expect(revoked).toEqual(["blob:1", "blob:2"]);
  expect(click).toHaveBeenCalledTimes(2);
  click.mockRestore();
  vi.unstubAllGlobals();
});
