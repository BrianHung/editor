import { docOf } from "@editor-components/test-utils";
import { basicSetup } from "@editor-components/basic";
import { modeOf } from "@editor-components/core";
import { act, cleanup, render } from "@testing-library/react";
import type { EditorState } from "prosemirror-state";
import { afterEach, expect, test } from "vitest";
import { Editor } from "../src";

afterEach(cleanup);

const extension = basicSetup();

// The `mode` prop's `mode.set` is applied as every transaction is, so `onStateChange` ("called after
// every transaction") hears it: an app that keeps the last state it was told of (to save it, or to
// drive a second view) has the new mode.
test("onStateChange hears the transaction a new mode prop makes", async () => {
  const states: EditorState[] = [];
  const tree = (mode: "edit" | "view") => (
    <Editor.Root
      extensions={extension}
      defaultContent={docOf(extension, ({ doc, p }) => doc(p("hi")))}
      mode={mode}
      onStateChange={(state) => states.push(state)}
    >
      <Editor.Content />
    </Editor.Root>
  );
  const { rerender } = render(tree("edit"));
  await act(async () => {});
  rerender(tree("view"));
  await act(async () => {});
  expect(states.length).toBeGreaterThan(0);
  expect(modeOf(states[states.length - 1]!)).toBe("view");
});
