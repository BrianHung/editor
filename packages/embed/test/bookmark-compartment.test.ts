import { basicSetup } from "@editor-components/basic";
import { Compartment, union, StateEffect } from "@editor-components/core";
import { setup } from "@editor-components/test-utils";
import { expect, test } from "vitest";
import { type BookmarkMetadata, embed, type BookmarkFetcher } from "../src";

const flush = async () => {
  for (let i = 0; i < 10; i++) await Promise.resolve();
};

test("a bookmark lookup survives embed reconfiguration", async () => {
  // a bookmark lookup under way survives its embed extension being reconfigured in a compartment (new options object, same fetch)
  const lookups: { signal: AbortSignal; answer: (meta: BookmarkMetadata | null) => void }[] = [];
  const fetchBookmark: BookmarkFetcher = (_url, signal) =>
    new Promise((resolve, reject) => {
      signal.addEventListener("abort", () => reject(signal.reason), { once: true });
      lookups.push({ signal, answer: resolve });
    });
  const slot = Compartment.define("slot");
  const { view, destroy } = setup(union(basicSetup(), slot.of(embed({ fetchBookmark }))), ({ doc, p }) => doc(p()));
  embed.insertBookmark("https://example.com/")(view.state, view.dispatch);
  expect(lookups).toHaveLength(1);
  // A host re-rendering with `embed({ fetchBookmark })` again (say, a `paste` option changed).
  view.dispatch(StateEffect.add(view.state.tr, slot.reconfigure(embed({ fetchBookmark, paste: "link" }))));
  await flush();
  // Either the first lookup goes on, or the reconfigured plugin asks again: the card must fill in.
  const live = lookups.filter((l) => !l.signal.aborted);
  expect(live).toHaveLength(1);
  live[0]?.answer({ title: "Example" });
  await flush();
  expect(view.state.doc.firstChild!.attrs.title).toBe("Example");
  destroy();
});
