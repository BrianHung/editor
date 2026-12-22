import { basicSetup } from "@editor-components/basic";
import { union } from "@editor-components/core";
import { setup } from "@editor-components/test-utils";
import { expect, test } from "vitest";
import { type BookmarkMetadata, embed } from "../src";

test("a bookmark lookup survives a plugin change", async () => {
  // a bookmark lookup under way survives the editor's plugins changing (a compartment reconfigured), as an upload does
  const lookups: { signal: AbortSignal; answer: (meta: BookmarkMetadata | null) => void }[] = [];
  const { view, destroy } = setup(
    union(
      basicSetup(),
      embed({
        // A lookup that stops when its signal aborts, as fetch does.
        fetchBookmark: (_url, signal) =>
          new Promise((resolve, reject) => {
            signal.addEventListener("abort", () => reject(signal.reason), { once: true });
            lookups.push({ signal, answer: resolve });
          }),
      }),
    ),
    ({ doc, p }) => doc(p()),
  );
  embed.insertBookmark("https://example.com/")(view.state, view.dispatch);
  expect(lookups).toHaveLength(1);
  view.updateState(view.state.reconfigure({ plugins: [...view.state.plugins] }));
  for (let i = 0; i < 5; i++) await Promise.resolve();
  // Either the lookup goes on, or it is asked again; the card must still fill in.
  expect(lookups.filter((l) => !l.signal.aborted)).toHaveLength(1);
  lookups.find((l) => !l.signal.aborted)?.answer({ title: "Example" });
  for (let i = 0; i < 5; i++) await Promise.resolve();
  expect(view.state.doc.firstChild!.attrs.title).toBe("Example");
  destroy();
});
