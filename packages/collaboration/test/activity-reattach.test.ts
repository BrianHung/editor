import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { Activity } from "../src/caret";

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

// An adapter's Activity outlives its editors (defineYjsCursors is made once and the editor remounts:
// React StrictMode, a route change). The last editor letting go clears the idle timers but keeps
// `#since`, so someone who moved just before keeps their name shown for good after the remount.
test("a caret drawn after the editors re-attach still goes idle", () => {
  const activity = new Activity(1000);
  const detach = activity.attach();
  activity.touch("ada");
  detach();
  activity.attach();
  const caret = activity.caret({ id: "ada", name: "Ada", color: "red" }, document);
  document.body.append(caret);
  expect(caret.hasAttribute("data-idle")).toBe(false);
  vi.advanceTimersByTime(1500);
  expect(caret.hasAttribute("data-idle")).toBe(true);
  caret.remove();
});
