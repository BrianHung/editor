import { union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/extensions";
import {
  FAILED_ATTR,
  type MediaUpload,
  type MediaUploadProgress,
  PREVIEW_ATTR,
  PROGRESS_ATTR,
  replaceMedia,
  retryMediaUpload,
  uploadMedia,
} from "@editor-components/media";
import { setup } from "@editor-components/test-utils";
import { closeHistory, undo } from "prosemirror-history";
import { afterEach, beforeAll, expect, test, vi } from "vitest";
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

test("replacing a file's upload is one undo step that gives back the old file, name and address together", async () => {
  const { upload, calls } = controlled();
  const { view, run } = (current = setup(
    union(defineBasicExtension(), defineFile({ upload })),
    '<div data-file><a href="https://cdn.example/old.pdf" download="old.pdf">old.pdf</a></div><p>hi</p>',
  ));
  view.dispatch(closeHistory(view.state.tr));
  const done = replaceMedia(view, 0, pdf());
  calls[0]!.finish("https://cdn.example/report.pdf");
  await done;
  expect(view.state.doc.firstChild!.attrs).toMatchObject({ src: "https://cdn.example/report.pdf", name: "report.pdf" });
  run(undo);
  expect(view.state.doc.firstChild!.attrs).toMatchObject({ src: "https://cdn.example/old.pdf", name: "old.pdf" });
  expect(view.state.doc.lastChild!.textContent).toBe("hi");
});

test("Retry shows the failed file's preview, still alive, and the preview is let go once the upload is done", async () => {
  vi.useFakeTimers();
  const revoked: string[] = [];
  let n = 0;
  URL.createObjectURL = () => `blob:preview-${++n}`;
  URL.revokeObjectURL = (url) => void revoked.push(url);
  try {
    const { upload, calls } = controlled();
    const { view, select } = (current = setup(union(defineBasicExtension(), defineFile({ upload })), "<p></p>"));
    select(1);
    const first = uploadMedia(view, [pdf()]);
    calls[0]!.fail();
    await first;
    vi.advanceTimersByTime(2000);
    const retry = retryMediaUpload(view, 0);
    const preview = (view.nodeDOM(0) as HTMLElement).getAttribute(PREVIEW_ATTR);
    expect(preview).toBe("blob:preview-1");
    expect(revoked).not.toContain(preview);
    calls[1]!.finish("https://cdn.example/report.pdf");
    await retry;
    vi.advanceTimersByTime(2000);
    expect(revoked).toEqual(["blob:preview-1"]);
  } finally {
    vi.useRealTimers();
    URL.createObjectURL = () => "blob:preview";
    URL.revokeObjectURL = () => {};
  }
});
