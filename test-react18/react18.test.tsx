import { defineComposer } from "@editor-components/composer";
import { union } from "@editor-components/core";
import { Editor } from "@editor-components/react";
import { act, createRef, type ReactElement, version } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, expect, test, vi } from "vitest";
import { EditorMenu, EditorMenuContent, EditorMenuTrigger } from "../apps/demo/registry/editor-menu";
import { defineMessage, MessageComposer } from "../apps/demo/registry/message-composer";
import { PageEditor } from "../apps/demo/registry/page-editor";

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

const message = union(defineComposer({ attachments: true }), defineMessage());

test("runs on React 18", () => {
  expect(version).toMatch(/^18\./);
});

test("the page editor renders its text", async () => {
  const page = await mount(<PageEditor defaultContent="<h1>Notes</h1><p>Hello</p>" />);
  const text = page.querySelector("[role=textbox]");
  expect(text?.getAttribute("aria-label")).toBe("Page text");
  expect(text?.textContent).toContain("Hello");
});

test("the composer renders its text, Attach and Send, and forwards refs", async () => {
  const box = createRef<HTMLDivElement>();
  const attach = createRef<HTMLButtonElement>();
  const page = await mount(
    <Editor.Root extension={message} defaultContent="<p>Hi</p>">
      <MessageComposer ref={box}>
        <MessageComposer.Content />
        <MessageComposer.Footer>
          <MessageComposer.Attach ref={attach} />
          <MessageComposer.Send />
        </MessageComposer.Footer>
      </MessageComposer>
    </Editor.Root>,
  );
  expect(page.querySelector("[role=textbox]")?.textContent).toBe("Hi");
  expect(box.current?.dataset.slot).toBe("message-composer");
  expect(attach.current?.getAttribute("aria-label")).toBe("Attach files");
  expect(page.querySelector("button[aria-label=Send]")).not.toBeNull();
});

test("a menu's popup forwards its ref", async () => {
  const popup = createRef<HTMLDivElement>();
  await mount(
    <EditorMenu defaultOpen>
      <EditorMenuTrigger>Open</EditorMenuTrigger>
      <EditorMenuContent ref={popup}>Items</EditorMenuContent>
    </EditorMenu>,
  );
  expect(popup.current?.textContent).toBe("Items");
});
