import { expect, test } from "vitest";
import { resizeAttrs, resizedSize, resizeKeyStep } from "../src/internal";

const from = { width: 300, height: null, align: "center" as const, fill: false, minWidth: 64, minHeight: 80 };
const box = { width: 300, height: 200 };

test("a drag stays within the column and limits", () => {
  // centred, a block grows on both sides: 10px of drag is 20px of width; it never passes the column or the minimum
  expect(resizedSize("right", from, box, 600, 10, 0)).toEqual({ width: 320, height: null });
  expect(resizedSize("left", { ...from, align: "start" }, box, 600, 10, 0)).toEqual({ width: 290, height: null });
  expect(resizedSize("right", from, box, 600, 1000, 0).width).toBe(600);
  expect(resizedSize("right", from, box, 600, -1000, 0).width).toBe(64);
  // a player as wide as the column stores no width of its own; the bottom handle sets the height
  expect(resizedSize("right", { ...from, fill: true }, box, 600, 1000, 0).width).toBeNull();
  expect(resizedSize("bottom", from, box, 600, 0, -500)).toEqual({ width: 300, height: 80 });
  expect(resizeAttrs("right", { width: 320, height: null }, from)).toEqual({ width: 320, layout: null });
  expect(resizeAttrs("right", { width: 300, height: null }, from)).toBeNull();
  expect([resizeKeyStep("left", "ArrowRight", true), resizeKeyStep("bottom", "ArrowUp", false), resizeKeyStep("left", "ArrowUp", false)]).toEqual([
    50,
    -10,
    null,
  ]);
});
