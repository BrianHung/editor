import type { Locator, Page } from "@playwright/test";
import { expect, test } from "./test";
import { positioned, toMiddle } from "./position";

// The message-composer examples: what the box's menus open against, the attachment tray, and the
// box on a phone.

/** The example that holds `locator`'s box: each export of demo.tsx is drawn in its own. */
const composerOf = (text: Locator) => text.locator("xpath=ancestor::*[@data-slot='message-composer'][1]");

async function anchorExample(page: Page) {
  await page.goto("/examples/message-composer/");
  const text = page.getByRole("textbox", { name: "Type / or @" });
  // At the window's foot, as a message box sits, so menus have room above the strip over it.
  await text.evaluate((el) => el.scrollIntoView({ block: "end" }));
  return { text, composer: composerOf(text), strip: page.getByTestId("anchor-element") };
}

/** The open `/` menu's card, where it settled. */
async function openSlash(page: Page, text: Locator, typed = "Hello /") {
  await text.click();
  await page.keyboard.type(typed);
  const list = page.getByRole("listbox", { name: "Blocks" });
  await expect(list).toBeVisible();
  return positioned(page.locator("[data-menu=blocks]").filter({ has: list }));
}

test.describe("menu anchor", () => {
  test("caret: the menu opens at the query, clear of the box's top", async ({ page }) => {
    const { text, composer } = await anchorExample(page);
    await expect(composer).toHaveAttribute("data-menu-anchor", "caret");
    const menu = await openSlash(page, text);
    const chip = (await text.locator("[data-autocomplete-query]").boundingBox())!;
    const box = (await composer.boundingBox())!;
    expect(menu.x).toBeCloseTo(chip.x, 0);
    expect(box.y - (menu.y + menu.height)).toBeCloseTo(4, 0);
  });

  test("box: the menu opens above the whole box", async ({ page }) => {
    const { text, composer } = await anchorExample(page);
    await page.getByRole("button", { name: "Box" }).click();
    await expect(composer).toHaveAttribute("data-menu-anchor", "box");
    const menu = await openSlash(page, text);
    const box = (await composer.boundingBox())!;
    expect(menu.x).toBeCloseTo(box.x, 0);
    expect(box.y - (menu.y + menu.height)).toBeCloseTo(4, 0);
  });

  test("element: menus open against the app's element", async ({ page }) => {
    const { text, composer, strip } = await anchorExample(page);
    await page.getByRole("button", { name: "Element" }).click();
    await expect(composer).toHaveAttribute("data-menu-anchor", "element");
    const menu = await openSlash(page, text);
    const at = (await strip.boundingBox())!;
    expect(menu.x).toBeCloseTo(at.x, 0);
    expect(at.y - (menu.y + menu.height)).toBeCloseTo(4, 0);
    await page.keyboard.press("Escape");
    await page.keyboard.type(" @");
    const people = page.getByRole("listbox", { name: "People" });
    await expect(people).toBeVisible();
    const p = await positioned(page.locator("[data-menu]").filter({ has: people }));
    expect(p.x).toBeCloseTo(at.x, 0);
  });
});

/** Files as a page's clipboard or a drag from the desktop carries them. */
async function transfer(text: Locator, kind: "paste" | "drop", files: { name: string; type: string }[]) {
  await text.evaluate(
    (el, { kind, files }) => {
      const data = new DataTransfer();
      for (const f of files) data.items.add(new File(["x".repeat(2048)], f.name, { type: f.type }));
      const box = el.getBoundingClientRect();
      const event =
        kind === "paste"
          ? new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true })
          : new DragEvent("drop", { dataTransfer: data, clientX: box.left + 10, clientY: box.top + 10, bubbles: true, cancelable: true });
      el.dispatchEvent(event);
    },
    { kind, files },
  );
}

async function trayExample(page: Page) {
  await page.goto("/examples/message-composer/");
  const text = page.getByRole("textbox", { name: "Message, or paste a file" });
  await toMiddle(text);
  const composer = composerOf(text);
  return { text, composer, tray: composer.getByRole("list", { name: "Attachments" }) };
}

test.describe("attachment tray", () => {
  test("a pasted file goes to the tray and out with the message", async ({ page }) => {
    // a pasted file goes to the tray, not the text, uploads, and goes out with the message
    const { text, composer, tray } = await trayExample(page);
    await text.click();
    await transfer(text, "paste", [{ name: "cat.png", type: "image/png" }]);
    await expect(tray.getByRole("listitem", { name: "cat.png" })).toBeVisible();
    await expect(text.locator("img")).toHaveCount(0);
    await expect(composer).toHaveAttribute("data-attachments", "1");
    // Sent with no text, once it is in.
    await expect(composer.getByRole("button", { name: "Send" })).toBeEnabled();
    await page.keyboard.press("Enter");
    await expect(page.getByTestId("sent").last()).toHaveText("📎 cat.png");
    await expect(tray).toHaveCount(0);
  });

  test("dropped files show progress in the tray; Retry", async ({ page }) => {
    // dropped files go to the tray, each with its progress until it is in; Retry after a failure
    const { text, tray } = await trayExample(page);
    await transfer(text, "drop", [
      { name: "notes.txt", type: "text/plain" },
      { name: "fail-once.pdf", type: "application/pdf" },
    ]);
    const notes = tray.getByRole("listitem", { name: "notes.txt" });
    await expect(notes).toBeVisible();
    await expect(notes.getByRole("progressbar", { name: "Uploading notes.txt" })).toBeVisible();
    await expect(notes).toHaveAttribute("data-status", "done");
    await expect(notes.getByText("2 KB")).toBeVisible();
    const failing = tray.getByRole("listitem", { name: "fail-once.pdf" });
    await expect(failing).toHaveAttribute("data-status", "failed");
    await expect(failing.getByRole("alert")).toHaveText("Upload failed");
    await failing.getByRole("button", { name: "Retry fail-once.pdf" }).click();
    await expect(failing).toHaveAttribute("data-status", "done");
  });

  test("← from text start enters the tray; Backspace removes", async ({ page }) => {
    // from the start of the text, ← goes into the tray; Backspace removes the file there; → goes back
    // At a quarter of the CPU, while the files upload: an arrow's move must reach the editor even
    // when something else redraws it before the browser says the selection changed.
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
    const { text, tray } = await trayExample(page);
    await text.click();
    await transfer(text, "paste", [
      { name: "a.txt", type: "text/plain" },
      { name: "b.txt", type: "text/plain" },
    ]);
    await expect(tray.getByRole("listitem")).toHaveCount(2);
    // A quarter in, and still going. By then the click is more than 200ms past: ProseMirror takes a
    // caret at the text's start that soon after focus for the browser resetting it, and puts it back.
    const progress = tray.getByRole("progressbar", { name: "Uploading a.txt" });
    await expect.poll(async () => Number(await progress.getAttribute("value"))).toBeGreaterThanOrEqual(0.25);
    await page.keyboard.type("hi");
    await page.keyboard.press("ArrowLeft");
    await page.keyboard.press("ArrowLeft");
    await expect(text).toBeFocused();
    await page.keyboard.press("ArrowLeft");
    await expect(tray.getByRole("listitem", { name: "b.txt" })).toBeFocused();
    await page.keyboard.press("ArrowLeft");
    await expect(tray.getByRole("listitem", { name: "a.txt" })).toBeFocused();
    await page.keyboard.press("Backspace");
    await expect(tray.getByRole("listitem")).toHaveCount(1);
    await expect(tray.getByRole("listitem", { name: "b.txt" })).toBeFocused();
    await page.keyboard.press("ArrowRight");
    await expect(text).toBeFocused();
    // Back at the text's start: typing goes in before what was there.
    await page.keyboard.type("Oh, ");
    await expect(text).toHaveText("Oh, hi");
    await expect(tray.getByRole("button", { name: "Remove b.txt" })).toBeAttached();
  });
});

/** Every edge of `inner` inside `outer`, to the pixel, read in one frame. */
async function inside(inner: Locator, outer: Locator) {
  const o = await outer.elementHandle();
  return inner.evaluate((i, o) => {
    const [a, b] = [i.getBoundingClientRect(), (o as Element).getBoundingClientRect()];
    return a.left >= b.left - 1 && a.top >= b.top - 1 && a.right <= b.right + 1 && a.bottom <= b.bottom + 1;
  }, o);
}

async function scene(page: Page, style: string) {
  await page.goto(`/gallery/#${style.toLowerCase()}`);
  const region = page.getByRole("region", { name: style }).first();
  const composer = region.locator("[data-slot=message-composer]").first();
  await composer.scrollIntoViewIfNeeded();
  return { region, composer };
}

for (const phone of [true, false])
  test.describe(phone ? "phone layout, 390px" : "desktop layout", () => {
    test.use({ viewport: phone ? { width: 390, height: 844 } : { width: 1280, height: 900 } });

    test("chat box: on a phone efforts move to the + menu", async ({ page }) => {
      // ChatGPT: on a phone the model button leaves the row, and its efforts are in the + menu
      const { region } = await scene(page, "ChatGPT");
      await expect(region.getByRole("button", { name: "Select ChatGPT model" })).toBeVisible({ visible: !phone });
      await region.getByRole("button", { name: "Add files and more" }).click();
      const high = page.getByRole("menuitemradio", { name: /^High/ });
      await expect(high).toBeVisible({ visible: phone });
      if (!phone) return;
      await high.click();
      // Picking an effort closes the menu, so + opens it again rather than toggling it shut.
      await expect(high).toBeHidden();
      await region.getByRole("button", { name: "Add files and more" }).click();
      await expect(page.getByRole("menuitemradio", { name: /^High/ })).toHaveAttribute("aria-checked", "true");
    });

    test("prompt box: on a phone the model joins send's row", async ({ page }) => {
      // Claude: on a phone the model comes into the box's row beside send, and Dictate goes to the + menu
      const { region, composer } = await scene(page, "Claude");
      const model = region.getByRole("button", { name: /^Model:/ });
      await expect(model).toHaveCount(1);
      expect(await inside(model, composer)).toBe(phone);
      await expect(composer.getByRole("button", { name: "Dictate" })).toBeVisible({ visible: !phone });
      if (phone) {
        const [m, voice] = await Promise.all([model.boundingBox(), composer.getByRole("button", { name: "Use voice mode" }).boundingBox()]);
        expect(Math.abs(m!.y + m!.height / 2 - (voice!.y + voice!.height / 2))).toBeLessThan(2);
        expect(m!.x + m!.width).toBeLessThanOrEqual(voice!.x);
      }
      await region.getByRole("button", { name: "Add files, connectors, and more" }).click();
      await expect(page.getByRole("menuitem", { name: "Dictate" })).toBeVisible({ visible: phone });
    });
  });

test("every chat box: a pasted file joins the tray", async ({ page }) => {
  // Slack, ChatGPT and Claude: a pasted file goes to the box's tray, and leaves with Remove
  for (const [style, placeholder] of [
    ["Slack", "Message #general"],
    ["ChatGPT", "Ask ChatGPT"],
    ["Claude", "How can I help you today?"],
  ] as const) {
    const { composer } = await scene(page, style);
    const text = composer.getByRole("textbox", { name: placeholder });
    await text.click();
    await transfer(text, "paste", [{ name: "photo.png", type: "image/png" }]);
    const tray = composer.getByRole("list", { name: "Attachments" });
    await expect(tray.getByRole("listitem", { name: "photo.png" })).toBeVisible();
    expect(await inside(tray, composer)).toBe(true);
    await tray.getByRole("button", { name: "Remove photo.png" }).click();
    await expect(tray).toHaveCount(0);
  }
});

test.describe("in an editor of the app's", () => {
  test("an app-owned view gets the box's parts via Provider", async ({ page }) => {
    // a view the app owns: the box's parts serve it through Editor.Provider, its placeholder, state and Send
    await page.goto("/examples/message-composer/");
    const text = page.getByRole("textbox", { name: "Describe the issue" });
    const box = text.locator("xpath=ancestor::*[@data-slot='composer'][1]");
    await text.scrollIntoViewIfNeeded();
    await expect(text).toHaveAttribute("aria-placeholder", "Describe the issue");
    await expect(text.locator("[data-placeholder]")).toHaveAttribute("data-placeholder", "Describe the issue");
    await expect(box).toHaveAttribute("data-empty", "");
    const send = box.getByRole("button", { name: "Send" });
    await expect(send).toBeDisabled();
    await text.click();
    await page.keyboard.type("Steps to reproduce");
    await expect(box).not.toHaveAttribute("data-empty");
    await expect(box).toHaveAttribute("data-focused", "");
    await send.click();
    await expect(page.getByTestId("sent").filter({ hasText: "Steps to reproduce" })).toBeVisible();
    await expect(text).toHaveText("");
    await expect(box).toHaveAttribute("data-empty", "");
  });

  test("a schema of the app's: the message goes out in it", async ({ page }) => {
    await page.goto("/examples/message-composer/");
    const text = page.getByRole("textbox", { name: "Message in the app's schema" });
    await text.scrollIntoViewIfNeeded();
    await text.click();
    await page.keyboard.type("Hello");
    await page.keyboard.press("Enter");
    await expect(page.getByTestId("sent").filter({ hasText: "Hello (in the app's schema)" })).toBeVisible();
  });
});
