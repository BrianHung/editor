import { expect, test } from "vitest";
import { EDGE_ZONE, edgeScrollSpeed } from "../src/scroll";

test("a drag scrolls faster the nearer the window's edge", () => {
  // none outside the 70px zone, a crawl at its inner side, 1500px/s at the edge, faster at each step in
  expect(edgeScrollSpeed(EDGE_ZONE)).toBe(0);
  expect(edgeScrollSpeed(EDGE_ZONE - 1)).toBeGreaterThanOrEqual(60);
  expect(edgeScrollSpeed(EDGE_ZONE - 1)).toBeLessThan(80);
  expect(edgeScrollSpeed(0)).toBe(1500);
  expect(edgeScrollSpeed(-20)).toBe(1500);
  const steps = [60, 45, 30, 15, 0].map(edgeScrollSpeed);
  expect(steps).toEqual([...steps].sort((a, b) => a - b));
});
