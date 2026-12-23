import { docOf } from "@editor-components/test-utils";
import { StateEffect, union } from "@editor-components/core";

import { basicSetup } from "@editor-components/basic";
import { Editor, type NodeViewComponentProps, useEditorView } from "@editor-components/react";
import { act, cleanup, render } from "@testing-library/react";
import type { EditorView } from "prosemirror-view";
import { forwardRef } from "react";
import { afterEach, expect, test } from "vitest";
import { image } from "../src";
import { MediaBlock } from "../src/react";
import { nodeComponents, remoteEffect } from "@editor-components/core/binding";

afterEach(cleanup);

// A view of one's own whose status is a <section>, through `render`, as every part takes it.
const View = forwardRef<HTMLElement, NodeViewComponentProps>(function View({ nodeProps: _, children, ...props }, ref) {
  return (
    <MediaBlock.Root {...props} ref={ref}>
      <MediaBlock.Frame>
        <MediaBlock.Status render={<section data-mine="" />} />
      </MediaBlock.Frame>
      <MediaBlock.Caption>{children}</MediaBlock.Caption>
    </MediaBlock.Root>
  );
});

let view: EditorView;
function Probe() {
  const mounted = useEditorView();
  if (mounted) view = mounted;
  return null;
}

test("MediaBlock.Status renders on failure or staleness", async () => {
  // MediaBlock.Status draws its `render` element when the upload failed or went stale, as it does while uploading
  const { container } = render(
    <Editor.Root extension={union(basicSetup(), image(), nodeComponents.of({ image: View }))} defaultContent={docOf(basicSetup(), ({ doc, p }) => doc(p()))}>
      <Probe />
      <Editor.Content />
    </Editor.Root>,
  );
  await act(async () => {});
  // Another peer's upload, with no presence at all: stale.
  act(() => {
    const image = view.state.schema.nodes.image!.create({ upload: "u1", uploadName: "photo.png" });
    view.dispatch(StateEffect.add(view.state.tr.replaceWith(0, view.state.doc.content.size, image), remoteEffect.of(true)));
  });
  const status = container.querySelector("[data-slot=media-status]")!;
  expect(status.getAttribute("data-state")).toBe("stale");
  expect(status.tagName).toBe("SECTION");
});
