import { defineBasicExtension } from "@editor-components/basic";
import { defineMode, type EditorMode, setMode, union } from "@editor-components/core";
import { setup } from "@editor-components/test-utils";
import { afterEach, beforeAll, beforeEach, expect, test, vi } from "vitest";
import { defineFile, type MediaUpload, type MediaUploadOptions, replaceMedia } from "../src";

beforeEach(() => vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "requestAnimationFrame", "cancelAnimationFrame"] }));
afterEach(() => vi.useRealTimers());
beforeAll(() => {
  URL.createObjectURL = () => "blob:preview";
  URL.revokeObjectURL = () => {};
});

test("a replacement under way puts its new address in whatever the mode, as a new upload does", async () => {
  for (const mode of ["comment", "view"] satisfies EditorMode[]) {
    const calls: (MediaUploadOptions & { finish: (src: string) => void })[] = [];
    const upload: MediaUpload = (_file, options) => new Promise((resolve) => calls.push({ ...options, finish: (src) => resolve({ src }) }));
    const { view, destroy } = setup(
      union(defineBasicExtension(), defineFile({ upload }), defineMode({ mode: "edit" })),
      '<div data-node="file"><a href="https://cdn.example/old.pdf" download="old.pdf">old.pdf</a></div><p>hi</p>',
    );
    const done = replaceMedia(view, new File(["%PDF"], "report.pdf", { type: "application/pdf" }), 0);
    await vi.advanceTimersByTimeAsync(16);
    view.updateState(setMode(view.state, mode));
    calls[0]!.finish("https://cdn.example/report.pdf");
    const uploaded = await done;
    const attrs = view.state.doc.firstChild!.attrs;
    // It says it uploaded, so the block must hold the new file.
    expect({ mode, uploaded, src: attrs.src, name: attrs.name }).toEqual({ mode, uploaded: true, src: "https://cdn.example/report.pdf", name: "report.pdf" });
    destroy();
  }
});
