import { defineBasicExtension } from "@editor-components/basic";
import { union } from "@editor-components/core";
import { setup } from "@editor-components/test-utils";
import { afterEach, expect, test, vi } from "vitest";
import { connectComposer, defineComposer, sendMessage } from "../src";

let current: ReturnType<typeof setup> | undefined;
afterEach(() => current?.destroy());

// The IME guard belongs to keys (core's composingKeymap). The Send button runs `sendMessage` with
// the view, as `useComposer().send()` does; on Android a word is composing whenever one is typed,
// and the button keeps the text's focus (keepFocus), so the composition is still open at the press.
test("the Send button sends while an IME composes the word typed last", async () => {
  current = setup(union(defineComposer(), defineBasicExtension()));
  const onSend = vi.fn();
  connectComposer(current.view, { onSend });
  current.type("hello");
  current.view.dom.dispatchEvent(new CompositionEvent("compositionstart", { data: "" }));
  expect(current.view.composing).toBe(true);
  const went = sendMessage(current.view.state, current.view.dispatch, current.view);
  await Promise.resolve();
  await Promise.resolve();
  expect(went).toBe(true);
  expect(onSend).toHaveBeenCalledTimes(1);
});
