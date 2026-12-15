import { defineBasicExtension } from "@editor-components/basic";
import { union } from "@editor-components/core";
import { Editor } from "@editor-components/react";
import data from "@emoji-components/data/en/iamcal.json";
import { act, cleanup, render } from "@testing-library/react";
import { EmojiProvider } from "emoji-components";
import { createRef } from "react";
import { afterEach, expect, test } from "vitest";
import { defineEmoji, defineEmojiCompletions } from "../src";
import { useEmojiMenu } from "../src/react";

afterEach(cleanup);
HTMLCanvasElement.prototype.getContext = () => null;

const field = createRef<HTMLInputElement>();
function Menu() {
  const menu = useEmojiMenu();
  // An input of the app's own, with its own ref, given through the prop getter.
  return <input {...menu.getInputProps({ ref: field })} />;
}

// use-emoji-menu.ts:19-30 `merge` chains functions only: the getter's own `ref: noRef` (line 138)
// replaces an object ref the app gives (Object.assign, own last). The app's ref is never set.
test("useEmojiMenu's getInputProps keeps the app's object ref", async () => {
  render(
    <EmojiProvider renderer="native" data={data} defaultFrequents={{}}>
      <Editor.Root extension={union(defineBasicExtension(), defineEmoji(), defineEmojiCompletions())}>
        <Editor.Content />
        <Menu />
      </Editor.Root>
    </EmojiProvider>,
  );
  await act(async () => {});
  // Observed: null.
  expect(field.current).toBeInstanceOf(HTMLInputElement);
});
