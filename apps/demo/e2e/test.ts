import { test as base, expect, type Page } from "@playwright/test";

/** A console message a test may see: its text, the specs it is seen in (any, without), and why it isn't fixed there. */
interface Allowed {
  text: RegExp;
  specs?: readonly string[];
  why: string;
}

/**
 * The console messages tests may see. Keep it short: a warning is fixed where it starts, and an entry
 * goes once its cause is gone.
 */
const ALLOWED: readonly Allowed[] = [
  {
    text: /This site appears to use a scroll-linked positioning effect/,
    why: "Firefox's advice whenever a scroll listener moves an element, as a popup following its anchor does (floating-ui's autoUpdate, under Base UI)",
  },
  {
    text: /^Base UI: A filterable menu opened without a <Menu\.Input>/,
    specs: ["code.spec.ts", "composition.spec.ts"],
    why: "the looks round's to fix: registry's block-menu.tsx and block-handle.tsx wrap a menu with no search field in Menu.FilterProvider",
  },
  {
    text: /^flushSync was called from inside a lifecycle method/,
    specs: ["link-paste.spec.ts"],
    why: "the looks round's to fix: registry's paste-menu.tsx opens its list from an effect of the paste's render, inside React's commit",
  },
];

/**
 * What the page and its own frames print as warnings and errors, and what it throws, but what's `allowed`.
 * A frame from another site (a YouTube embed) prints its own: its player warns
 * "No available adapters." when headless Chromium has no GPU.
 */
export function watchConsole(page: Page, allowed: readonly Pick<Allowed, "text">[] = []): () => string[] {
  const found: string[] = [];
  const own = (url: string) => !URL.canParse(url) || new URL(url).origin === new URL(page.url()).origin;
  page.on("pageerror", (error) => found.push(`pageerror: ${error.message}`));
  page.on("console", (message) => {
    const type = message.type();
    if (type !== "warning" && type !== "error") return;
    const text = message.text();
    if (own(message.location().url) && !allowed.some((entry) => entry.text.test(text))) found.push(`${type}: ${text}`);
  });
  return () => found;
}

/** Playwright's `test`, failing a test whose page warned or erred unexpectedly (`watchConsole`). */
export const test = base.extend<{ quietConsole: undefined }>({
  quietConsole: [
    async ({ page }, use, { file }) => {
      const found = watchConsole(
        page,
        ALLOWED.filter((entry) => !entry.specs || entry.specs.some((spec) => file.endsWith(`/${spec}`))),
      );
      await use(undefined);
      expect(found(), "console warnings and errors").toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };
