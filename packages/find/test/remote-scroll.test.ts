import { addEffects, union } from "@editor-components/core";
import { remoteEffect } from "@editor-components/core/internal";
import { defineBasicExtension } from "@editor-components/basic";
import { setup } from "@editor-components/test-utils";
import { afterEach, expect, test, vi } from "vitest";
import { defineFind, setFindQuery } from "../src";

let current: ReturnType<typeof setup> | undefined;
afterEach(() => {
  current?.destroy();
  vi.restoreAllMocks();
});

test("another peer's typing doesn't scroll the page back to the current match", () => {
  const { view, run, press } = (current = setup(union(defineBasicExtension(), defineFind()), "<p>intro</p><p>a cat</p>"));
  press("Mod-f");
  run(setFindQuery("cat"));
  // The match is far below; the person scrolled away from it on purpose, focus in the find bar.
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
    return (this as HTMLElement).classList?.contains("ProseMirror-active-search-match")
      ? ({ top: 5000, bottom: 5020, left: 0, right: 10 } as DOMRect)
      : ({ top: 0, bottom: 800, left: 0, right: 1000 } as DOMRect);
  });
  const scroll = vi.fn();
  Element.prototype.scrollIntoView = scroll;
  // A peer types in the first paragraph, which maps the selection (the match) along.
  view.dispatch(addEffects(view.state.tr.insertText("x", 1), remoteEffect.of(true)));
  expect(scroll).not.toHaveBeenCalled();
});
