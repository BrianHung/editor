// @vitest-environment node
import { defineBasicExtension } from "@editor-components/basic";
import { union } from "@editor-components/core";
import { Editor } from "@editor-components/react";
import { renderToString } from "react-dom/server";
import { expect, test } from "vitest";
import { defineEmbed } from "../src";
import { defineEmbedViews } from "../src/react";

// An embed drawn on a server (`Editor.Static` with `renderToString`) has no window: `EmbedView` passes
// no origin, `embedFrameAttrs` defaults it to null, and null counts as "not the page's origin", so the
// frame keeps `allow-same-origin` beside `allow-scripts`. When the page that serves this HTML is on
// the frame's origin, the frame can lift its own sandbox; hydration doesn't fix the attribute, and a
// sandbox change only applies on the frame's next navigation anyway. The schema's own `toDOM` already
// treats an unknown page as same-origin for this reason (`frameSandbox(provider, { sameOrigin: true })`).
test("a frame drawn without knowing the page's origin never gets allow-same-origin with allow-scripts", () => {
  const extension = union(defineBasicExtension(), defineEmbed({ generic: true }), defineEmbedViews());
  const content = { type: "doc", content: [{ type: "embed", attrs: { url: "https://app.example/shared/page" } }] };
  const html = renderToString(
    <Editor.Static extension={extension} content={content}>
      <Editor.Content />
    </Editor.Static>,
  );
  const sandbox = /<iframe[^>]*sandbox="([^"]*)"/.exec(html)?.[1];
  expect(sandbox).toContain("allow-scripts");
  expect(sandbox).not.toContain("allow-same-origin");
});
