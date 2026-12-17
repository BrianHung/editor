import { basicSetup } from "@editor-components/basic";
import { union } from "@editor-components/core";
import { setup } from "@editor-components/test-utils";
import { expect, test } from "vitest";
import { embed } from "../src";

const flush = async () => {
  for (let i = 0; i < 5; i++) await Promise.resolve();
};

test("a bookmark before a failed copy is looked up", async () => {
  // a bookmark put in just before another of the same link whose lookup failed is looked up, as one put in after it is
  const asked: number[] = [];
  const { view, destroy } = setup(
    union(basicSetup(), embed({ fetchBookmark: () => (asked.push(1), Promise.reject(new Error("offline"))) })),
    // A bookmark never looked up (no title slot), and a line after it.
    '<figure data-node="bookmark" data-url="https://example.com/"><a href="https://example.com/"><span data-slot="bookmark-url">https://example.com/</span></a><figcaption></figcaption></figure><p></p>',
  );
  const bookmark = () => view.state.schema.nodes.bookmark!.create({ url: "https://example.com/" });
  expect(view.state.doc.firstChild!.attrs.title).toBeNull();
  // After it: asked.
  view.dispatch(view.state.tr.insert(view.state.doc.firstChild!.nodeSize, bookmark()));
  await flush();
  expect(asked).toHaveLength(1);
  // Before it: asked too, though the new block maps back onto the old one.
  view.dispatch(view.state.tr.insert(0, bookmark()));
  await flush();
  expect(asked).toHaveLength(2);
  destroy();
});
