import { afterEach, expect, test } from "vitest";
import { scrollerOf } from "@editor-components/extensions/scroller";

afterEach(() => void document.body.replaceChildren());

test("scrollerOf finds the nearest vertical scroller", () => {
  // scrollerOf finds the nearest box that scrolls up and down; with scrolling, only one with more to show
  document.body.innerHTML = '<div id="outer" style="overflow-y: auto"><div id="inner" style="overflow-y: hidden"><p id="text">x</p></div></div>';
  const text = document.getElementById("text")!;
  const outer = document.getElementById("outer")!;
  expect(scrollerOf(text)).toBe(outer);
  // jsdom lays nothing out: the box is as tall as its content, so it has nothing to scroll.
  expect(scrollerOf(text, { overflowing: true })).toBe(null);
  Object.defineProperty(outer, "scrollHeight", { value: 500 });
  Object.defineProperty(outer, "clientHeight", { value: 100 });
  expect(scrollerOf(text, { overflowing: true })).toBe(outer);
  expect(scrollerOf(outer)).toBe(null);
});
