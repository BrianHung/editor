import type { MediaUploader } from "@editor-components/media";

/**
 * Stands in for your storage: it reports progress for three seconds, then keeps the file in the page
 * (a blob: URL, which both editors here can load). Deleting the block stops it.
 */
export const upload: MediaUploader = (file, { onProgress, signal }) =>
  new Promise((resolve, reject) => {
    let step = 0;
    const timer = setInterval(() => {
      onProgress({ loaded: ++step, total: 30 });
      if (step < 30) return;
      clearInterval(timer);
      resolve({ src: URL.createObjectURL(file) });
    }, 100);
    signal.addEventListener("abort", () => {
      clearInterval(timer);
      reject(signal.reason);
    });
  });
