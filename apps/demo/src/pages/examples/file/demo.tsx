import { union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/extensions/basic";
import { defineFile, defineImage, defineMediaUpload, type MediaUpload } from "@editor-components/media";
import { defineImageViews } from "@editor-components/media/react";
import { Editor } from "@editor-components/react";
import { defineFileBlock, FilePicker } from "@/components/ui/file-block";
import { ImageControls } from "@/components/ui/image-controls";
import { SlashMenu } from "@/components/ui/slash-menu";

// Stands in for your storage: it reports progress for a second, then keeps the file in the page
// (a blob: URL). A file whose name has "fail" in it fails the first time, to show Retry.
const failed = new Set<string>();
const upload: MediaUpload = (file, { onProgress, signal }) =>
  new Promise((resolve, reject) => {
    let loaded = 0;
    // Deleting or undoing the block while it uploads stops the upload.
    signal.addEventListener("abort", () => {
      clearInterval(timer);
      reject(signal.reason);
    });
    const timer = setInterval(() => {
      loaded = Math.min(file.size, loaded + Math.max(1, file.size / 10));
      onProgress({ loaded, total: file.size });
      if (loaded < file.size) return;
      clearInterval(timer);
      if (/fail/i.test(file.name) && !failed.has(file.name)) {
        failed.add(file.name);
        reject(new Error("The connection dropped."));
      } else resolve({ src: URL.createObjectURL(file) });
    }, 100);
  });

// One upload for every media block: an image stays an image, any other file is a file block.
const extension = union(defineBasicExtension(), defineImage(), defineImageViews(), defineFile(), defineFileBlock(), defineMediaUpload(upload));

const content = `
  <p>Drop or paste a file here, or type <code>/file</code>. Click a file to download it.</p>
  <div data-node="file" data-size="13264" data-mime-type="application/pdf"><a href="https://www.w3.org/WAI/ER/tests/xhtml/testfiles/resources/pdf/dummy.pdf">dummy.pdf</a></div>
  <div data-node="file"></div>
  <p></p>
`;

export function FileDemo() {
  return (
    <Editor.Root extension={extension} defaultContent={content}>
      <Editor.Content aria-label="File demo" className="w-full max-w-xl" />
      <SlashMenu />
      <FilePicker />
      <ImageControls />
    </Editor.Root>
  );
}
