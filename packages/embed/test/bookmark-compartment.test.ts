import { defineBasicExtension } from "@editor-components/basic";
import { defineCompartment, union } from "@editor-components/core";
import { setup } from "@editor-components/test-utils";
import { expect, test } from "vitest";
import { type BookmarkMetadata, defineEmbed, type FetchBookmark, insertBookmark } from "../src";

const flush = async () => {
  for (let i = 0; i < 10; i++) await Promise.resolve();
};

test("a bookmark lookup under way survives its embed extension being reconfigured in a compartment (new options object, same fetch)", async () => {
  const lookups: { signal: AbortSignal; answer: (meta: BookmarkMetadata | null) => void }[] = [];
  const fetchBookmark: FetchBookmark = (_url, signal) =>
    new Promise((resolve, reject) => {
      signal.addEventListener("abort", () => reject(signal.reason), { once: true });
      lookups.push({ signal, answer: resolve });
    });
  const slot = defineCompartment();
  const { view, destroy } = setup(union(defineBasicExtension(), slot.of(defineEmbed({ fetchBookmark }))), "<p></p>");
  insertBookmark("https://example.com/")(view.state, view.dispatch);
  expect(lookups).toHaveLength(1);
  // A host re-rendering with `defineEmbed({ fetchBookmark })` again (say, a `paste` option changed).
  view.updateState(slot.reconfigure(view.state, defineEmbed({ fetchBookmark, paste: "link" })));
  await flush();
  // Either the first lookup goes on, or the reconfigured plugin asks again: the card must fill in.
  const live = lookups.filter((l) => !l.signal.aborted);
  expect(live).toHaveLength(1);
  live[0]?.answer({ title: "Example" });
  await flush();
  expect(view.state.doc.firstChild!.attrs.title).toBe("Example");
  destroy();
});
