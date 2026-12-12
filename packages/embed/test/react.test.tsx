import { union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/basic";
import { Editor } from "@editor-components/react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, expect, test } from "vitest";
import { defineEmbed } from "../src";
import { defineEmbedViews } from "../src/react";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | undefined;
afterEach(() => {
  act(() => root?.unmount());
  document.body.replaceChildren();
});

const extension = union(defineBasicExtension(), defineEmbed(), defineEmbedViews());

async function mount(content: string) {
  const place = document.body.appendChild(document.createElement("div"));
  root = createRoot(place);
  await act(async () =>
    root!.render(
      <Editor.Root extension={extension} defaultContent={content}>
        <Editor.Content />
      </Editor.Root>,
    ),
  );
  return place;
}

test("a bookmark's icon and picture that both fail to load are each dropped once, and neither is drawn again", async () => {
  const place = await mount(
    '<figure data-node="bookmark"><a href="https://example.com/"><span data-slot="bookmark-title">Example</span><img data-slot="bookmark-icon" src="https://example.com/icon.png"><img data-slot="bookmark-image" src="https://example.com/image.png"></a></figure>',
  );
  const img = (slot: string) => place.querySelector<HTMLImageElement>(`[data-slot=bookmark-card] [data-slot=${slot}]`);
  expect(img("bookmark-icon")).not.toBeNull();
  expect(img("bookmark-image")).not.toBeNull();
  await act(async () => img("bookmark-icon")!.dispatchEvent(new Event("error")));
  expect(img("bookmark-icon")).toBeNull();
  await act(async () => img("bookmark-image")!.dispatchEvent(new Event("error")));
  expect(img("bookmark-image")).toBeNull();
  expect(img("bookmark-icon")).toBeNull();
});
