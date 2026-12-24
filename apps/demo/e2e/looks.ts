import type { Locator, Page } from "@playwright/test";

/** The default page editor and each style's page editor in the gallery, by its text's label. */
export const LOOKS = [
  { id: "default", url: "/examples/page-editor/", label: "Page text" },
  ...["Notion", "Linear", "Slack", "Claude", "ChatGPT"].map((name) => ({
    id: name.toLowerCase(),
    url: `/gallery/#${name.toLowerCase()}`,
    label: `${name} page editor`,
  })),
];

/** The editor's content replaced by `html`, pasted as a person would paste it. */
export async function pasteOver(page: Page, text: Locator, html: string) {
  await text.click();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.press("Backspace");
  await text.evaluate((el, html) => {
    const data = new DataTransfer();
    data.setData("text/html", html);
    data.setData("text/plain", el.textContent ?? "");
    el.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
  }, html);
}
