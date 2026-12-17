import { defineBasicExtension } from "@editor-components/basic";
import { defineComposer } from "@editor-components/composer";
import { Composer } from "@editor-components/composer/react";
import { union } from "@editor-components/core";
import { Editor } from "@editor-components/react";
import { act, createRef, type ReactElement, version } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, expect, test, vi } from "vitest";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
// jsdom has no ResizeObserver, which a menu's scroll fade uses.
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

// jsdom has no matchMedia, which the toolbar reads to dock on a phone.
window.matchMedia ??= (query: string) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {} }) as unknown as MediaQueryList;

let root: Root | null = null;
let host: HTMLElement | null = null;
// React 18's development warnings (a ref it drops, a prop it doesn't know) fail the test that caused them.
const warn = vi.spyOn(console, "error");

async function mount(element: ReactElement) {
  host = document.body.appendChild(document.createElement("div"));
  const mounted = createRoot(host);
  root = mounted;
  await act(async () => mounted.render(element));
  return host;
}

afterEach(async () => {
  const mounted = root;
  if (mounted) await act(async () => mounted.unmount());
  host?.remove();
  root = host = null;
  const warnings = warn.mock.calls.map((args) => String(args[0])).filter((message) => message.startsWith("Warning:"));
  warn.mockClear();
  expect(warnings).toEqual([]);
});

const composer = union(defineBasicExtension(), defineComposer());

test("runs on React 18", () => {
  expect(version).toMatch(/^18\./);
});

test("the editor renders its text", async () => {
  const page = await mount(
    <Editor.Root extension={composer} defaultContent="<p>Hello</p>">
      <Editor.Content aria-label="Page text" />
    </Editor.Root>,
  );
  const text = page.querySelector("[role=textbox]");
  expect(text?.getAttribute("aria-label")).toBe("Page text");
  expect(text?.textContent).toBe("Hello");
});

test("the composer's parts render and forward refs", async () => {
  const box = createRef<HTMLDivElement>();
  const send = createRef<HTMLButtonElement>();
  const page = await mount(
    <Editor.Root extension={composer} defaultContent="<p>Hi</p>">
      <Composer.Root ref={box}>
        <Composer.Content />
        <Composer.Footer>
          <Composer.Send ref={send} aria-label="Send" />
        </Composer.Footer>
      </Composer.Root>
    </Editor.Root>,
  );
  expect(page.querySelector("[role=textbox]")?.textContent).toBe("Hi");
  expect(box.current?.contains(send.current)).toBe(true);
  expect(send.current?.getAttribute("aria-label")).toBe("Send");
});
