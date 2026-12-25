import { union } from "@editor-components/core";
import { basicSetup } from "@editor-components/basic";
import { type UseMediaToolbar, useMediaToolbar } from "@editor-components/media/react";
import { Editor, useEditorView } from "@editor-components/react";
import { NodeSelection } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, expect, test } from "vitest";
import type { EmbedProvider } from "../src";
import { embed } from "../src/react";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | undefined;
afterEach(() => {
  act(() => root?.unmount());
  document.body.replaceChildren();
});

const extension = union(basicSetup(), embed());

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

test("failing bookmark pictures are dropped once", async () => {
  // a bookmark's icon and picture that both fail to load are each dropped once, and neither is drawn again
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

let toolbar!: UseMediaToolbar;
let view: EditorView | null = null;
function EmbedToolbarProbe() {
  toolbar = useMediaToolbar(["embed", "bookmark"]);
  view = useEditorView();
  return null;
}

test("an embed toolbar names its provider and converts it", async () => {
  // useMediaToolbar(["embed", "bookmark"]) is the embed toolbar: the provider from embed's spec, and what it converts to
  const player: EmbedProvider = {
    name: "player",
    title: "Player",
    match: (url) => (url.hostname === "video.example" ? { src: `https://player.example${url.pathname}`, aspectRatio: 16 / 9 } : null),
    sandbox: ["allow-scripts"],
  };
  const place = document.body.appendChild(document.createElement("div"));
  root = createRoot(place);
  await act(async () =>
    root!.render(
      <Editor.Root
        extension={union(basicSetup(), embed({ providers: [player] }))}
        defaultContent={'<figure data-node="bookmark"><a href="https://video.example/v/abc"></a></figure>'}
      >
        <Editor.Content />
        <EmbedToolbarProbe />
      </Editor.Root>,
    ),
  );
  const select = () => act(() => view!.dispatch(view!.state.tr.setSelection(NodeSelection.create(view!.state.doc, 0))));
  select();
  expect(toolbar).toMatchObject({ open: true, type: "bookmark", provider: null, convertsTo: "embed" });
  act(() => toolbar.convert());
  select();
  expect(view!.state.doc.firstChild!.type.name).toBe("embed");
  expect(toolbar).toMatchObject({ type: "embed", provider: "Player", convertsTo: "bookmark" });
});
