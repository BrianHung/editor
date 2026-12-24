// chatgpt's copy of registry/sample-data.ts, written by `npm run build:styles` from it and registry/styles/chatgpt.ts: edit those.
import type { MediaUploader } from "@editor-components/media";
import type { Mentionable } from "@/registry/styles/chatgpt/mention-menu";

// Stand-ins for your app's data and server, so a block runs as soon as it is added. Replace each
// with your own: your members, your search endpoint, your storage.

/** The workspace's members. */
export const people: Mentionable[] = [
  { id: "ada", kind: "person", label: "Ada Lovelace", detail: "Engineering" },
  { id: "grace", kind: "person", label: "Grace Hopper", detail: "Compilers" },
  { id: "alan", kind: "person", label: "Alan Turing", detail: "Research" },
  { id: "katherine", kind: "person", label: "Katherine Johnson", detail: "Trajectories" },
  { id: "margaret", kind: "person", label: "Margaret Hamilton", detail: "Flight software" },
];

/** How long the stand-in server takes: 150 to 300ms, so answers arrive out of order now and then. */
const latency = () => 150 + Math.random() * 150;

/**
 * A search over `items` as a server answers one: later, and with nothing once the query moves on
 * (`signal` aborts), which autocomplete drops as stale. `matches` says which items a query finds;
 * `rank`, which come first.
 */
export function simulateSearch<T>(items: readonly T[], matches: (item: T, query: string) => boolean, rank?: (a: T, b: T, query: string) => number) {
  return (query: string, signal: AbortSignal, delay = latency()): Promise<T[]> =>
    new Promise((resolve) => {
      const timer = setTimeout(() => {
        const q = query.toLowerCase();
        const found = items.filter((item) => matches(item, q));
        resolve(rank ? found.sort((a, b) => rank(a, b, q)) : found);
      }, delay);
      signal.addEventListener("abort", () => {
        clearTimeout(timer);
        resolve([]);
      });
    });
}

/** An upload that keeps each file in the page as a blob: URL; yours sends it to your storage. */
export const blobUpload: MediaUploader = async (file) => ({ src: URL.createObjectURL(file) });
