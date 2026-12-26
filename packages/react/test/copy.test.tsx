import { act, renderHook } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { useCopy } from "../src/utils";

afterEach(() => vi.useRealTimers());

test("useCopy copies and briefly reports success", async () => {
  // useCopy puts text on the clipboard and says so for a moment after the last copy; a refused copy says nothing
  vi.useFakeTimers();
  const writeText = vi.fn(async (_: string) => {});
  Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
  const { result } = renderHook(() => useCopy({ duration: 1000 }));
  await act(async () => result.current.copy("one"));
  expect(writeText).toHaveBeenLastCalledWith("one");
  expect(result.current.copied).toBe(true);
  await act(async () => void vi.advanceTimersByTime(600));
  await act(async () => result.current.copy("two"));
  await act(async () => void vi.advanceTimersByTime(600));
  expect(result.current.copied).toBe(true);
  await act(async () => void vi.advanceTimersByTime(500));
  expect(result.current.copied).toBe(false);
  writeText.mockRejectedValueOnce(new Error("refused"));
  await act(async () => result.current.copy("three"));
  expect(result.current.copied).toBe(false);
});
