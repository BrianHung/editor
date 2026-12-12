import type { MediaUpload } from "@editor-components/media";

const failed = new Set<string>();

/**
 * Stands in for your storage in the message boxes' demos: it reports progress for `duration`
 * milliseconds, then keeps the file in the page as a blob: URL. A file whose name starts with
 * `fail` fails the first time, so Retry has something to do. Removing the file stops it.
 */
export function demoUpload(duration = 1200): MediaUpload {
  return (file, { onProgress, signal }) =>
    new Promise((resolve, reject) => {
      const steps = 12;
      let step = 0;
      const timer = setInterval(() => {
        onProgress({ loaded: ++step, total: steps });
        if (step < steps) return;
        clearInterval(timer);
        if (file.name.startsWith("fail") && !failed.has(file.name)) {
          failed.add(file.name);
          reject(new Error("The demo's storage turned this one away"));
        } else resolve({ src: URL.createObjectURL(file) });
      }, duration / steps);
      signal.addEventListener("abort", () => {
        clearInterval(timer);
        reject(signal.reason);
      });
    });
}
