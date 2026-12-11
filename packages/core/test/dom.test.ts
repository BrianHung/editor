import { afterEach, expect, test } from "vitest";
import { randomId, scrollerOf } from "../src";

afterEach(() => void document.body.replaceChildren());

test("randomId is 12 hex characters, a new one each time", () => {
  const ids = new Set(Array.from({ length: 100 }, randomId));
  expect(ids.size).toBe(100);
  for (const id of ids) expect(id).toMatch(/^[0-9a-f]{12}$/);
});

test("scrollerOf finds the nearest box that scrolls up and down; with scrolling, only one with more to show", () => {
  document.body.innerHTML = '<div id="outer" style="overflow-y: auto"><div id="inner" style="overflow-y: hidden"><p id="text">x</p></div></div>';
  const text = document.getElementById("text")!;
  const outer = document.getElementById("outer")!;
  expect(scrollerOf(text)).toBe(outer);
  // jsdom lays nothing out: the box is as tall as its content, so it has nothing to scroll.
  expect(scrollerOf(text, true)).toBe(null);
  Object.defineProperty(outer, "scrollHeight", { value: 500 });
  Object.defineProperty(outer, "clientHeight", { value: 100 });
  expect(scrollerOf(text, true)).toBe(outer);
  expect(scrollerOf(outer)).toBe(null);
});
