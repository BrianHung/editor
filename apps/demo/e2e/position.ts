import { expect, type Locator } from "@playwright/test";

type Box = NonNullable<Awaited<ReturnType<Locator["boundingBox"]>>>;

/**
 * The box of something placed after it shows: a popup, a menu, a toolbar, a card. A popup is
 * visible a moment before it is placed (Floating UI measures, then React moves it), and under load
 * that moment lasts long enough for a test to read it. This reads the box once per two frames until
 * it is the same three times running, so a position assertion reads where the popup settled, with
 * its numbers unchanged.
 */
export async function positioned(locator: Locator): Promise<Box> {
  const page = locator.page();
  let last = "";
  let same = 0;
  let box: Box | null = null;
  await expect
    .poll(
      async () => {
        await page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
        box = await locator.boundingBox();
        const now = JSON.stringify(box);
        same = box && now === last ? same + 1 : 0;
        last = now;
        return same >= 2;
      },
      { message: "the box to stop moving", intervals: [0] },
    )
    .toBe(true);
  return box!;
}
