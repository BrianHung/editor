import type { Page } from "@playwright/test";

// Keys that move the caret natively. On macOS Playwright sends Mac editing commands, where End and
// ⌘End don't move it (End scrolls, ⌘End does nothing), so these are the Mac keys there.
const mac = process.platform === "darwin";
/** To the start of the line. */
export const lineStart = mac ? "Meta+ArrowLeft" : "Home";
/** To the end of the line. */
export const lineEnd = mac ? "Meta+ArrowRight" : "End";
/** Select to the start of the line. */
export const selectToLineStart = mac ? "Meta+Shift+ArrowLeft" : "Shift+Home";
/** To the end of the document. */
export const docEnd = mac ? "Meta+ArrowDown" : "Control+End";

/**
 * Wait until the editor's post-focus selection sync has run. When the text gains focus,
 * prosemirror-view schedules a 20ms timer that writes its selection back to the DOM. A native
 * selection move made before that timer fires (the keys above, the arrows) is undone, and under
 * load a test's keys land inside the window. A timer with the same delay, scheduled after it, runs
 * after it (timers of equal delay run in the order they were set), so this waits for that one write
 * and no longer. Call it after a click or refocus and before keys the browser handles itself.
 */
export async function focusSettled(page: Page) {
  await page.evaluate(() => new Promise<void>((resolve) => setTimeout(resolve, 20)));
}
