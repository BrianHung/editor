import { StateEffect, requestMeasure, union } from "@editor-components/core";

import { basicSetup } from "@editor-components/basic";
import { setup, tagged } from "@editor-components/test-utils";
import { afterEach, expect, test, vi } from "vitest";
import { find } from "../src";
import { remoteEffect } from "@editor-components/core/binding";

const b = tagged(basicSetup());

let current: ReturnType<typeof setup> | undefined;
afterEach(() => {
  current?.destroy();
  vi.restoreAllMocks();
});

test("peer typing doesn't scroll back to the current match", () => {
  const { view, run, press } = (current = setup(union(basicSetup(), find()), b.doc(b.p("intro"), b.p("a cat"))));
  press("Mod-f");
  run(find.setQuery("cat"));
  requestMeasure.flush(view);
  // The match is far below; the person scrolled away from it on purpose, focus in the find bar.
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
    return (this as HTMLElement).classList?.contains("ProseMirror-active-search-match")
      ? ({ top: 5000, bottom: 5020, left: 0, right: 10 } as DOMRect)
      : ({ top: 0, bottom: 800, left: 0, right: 1000 } as DOMRect);
  });
  const scroll = vi.fn();
  Element.prototype.scrollIntoView = scroll;
  // A peer types in the first paragraph, which maps the selection (the match) along.
  view.dispatch(StateEffect.add(view.state.tr.insertText("x", 1), remoteEffect.of(true)));
  requestMeasure.flush(view);
  expect(scroll).not.toHaveBeenCalled();
});
