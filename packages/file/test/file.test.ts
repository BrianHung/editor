import { union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/extensions";
import { FAILED_ATTR, type MediaUpload, type MediaUploadProgress, PROGRESS_ATTR, retryMediaUpload, uploadMedia } from "@editor-components/media";
import { setup } from "@editor-components/test-utils";
import { afterEach, beforeAll, expect, test } from "vitest";
import { defineFile } from "../src";

let current: ReturnType<typeof setup> | undefined;
afterEach(() => current?.destroy());
beforeAll(() => {
  URL.createObjectURL = () => "blob:preview";
  URL.revokeObjectURL = () => {};
});

/** An upload the test answers: each call waits for `progress`, `finish` or `fail`. */
function controlled() {
  const calls: { progress: (p: MediaUploadProgress) => void; finish: (src: string) => void; fail: () => void }[] = [];
  const upload: MediaUpload = (_file, { onProgress }) =>
    new Promise((resolve, reject) => calls.push({ progress: onProgress, finish: (src) => resolve({ src }), fail: () => reject(new Error("offline")) }));
  return { upload, calls };
}

const pdf = () => new File(["%PDF"], "report.pdf", { type: "application/pdf" });

test("a file goes in at once with its name and size, shows how far its upload has got, then takes its address", async () => {
  const { upload, calls } = controlled();
  const { view, doc, select } = (current = setup(union(defineBasicExtension(), defineFile({ upload })), "<p></p>"));
  select(1);
  const done = uploadMedia(view, [pdf()]);
  expect(doc()).toBe("doc(file, paragraph)");
  expect(view.state.doc.firstChild!.attrs).toMatchObject({ src: "", name: "report.pdf", size: 4, mimeType: "application/pdf" });
  calls[0]!.progress({ loaded: 1, total: 2 });
  expect((view.nodeDOM(0) as HTMLElement).getAttribute(PROGRESS_ATTR)).toBe("0.5");
  calls[0]!.finish("https://cdn.example/report.pdf");
  await done;
  expect(view.state.doc.firstChild!.attrs.src).toBe("https://cdn.example/report.pdf");
  expect((view.nodeDOM(0) as HTMLElement).hasAttribute(PROGRESS_ATTR)).toBe(false);
});

test("a failed upload keeps its block, marked failed, and Retry uploads the same file again", async () => {
  const { upload, calls } = controlled();
  const { view, select } = (current = setup(union(defineBasicExtension(), defineFile({ upload })), "<p></p>"));
  select(1);
  const first = uploadMedia(view, [pdf()]);
  calls[0]!.fail();
  await first;
  expect(view.state.doc.firstChild!.attrs).toMatchObject({ src: "", name: "report.pdf" });
  expect((view.nodeDOM(0) as HTMLElement).hasAttribute(FAILED_ATTR)).toBe(true);
  const retry = retryMediaUpload(view, 0);
  calls[1]!.finish("https://cdn.example/report.pdf");
  expect(await retry).toBe(true);
  expect(view.state.doc.firstChild!.attrs.src).toBe("https://cdn.example/report.pdf");
  expect((view.nodeDOM(0) as HTMLElement).hasAttribute(FAILED_ATTR)).toBe(false);
});
