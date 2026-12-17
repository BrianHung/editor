// The fixture in a jsdom page, imported once the page is global: prosemirror-view reads it as it
// loads. jsdom's events replace Node's own, which its elements refuse to dispatch.
import { JSDOM } from "jsdom";

const { window } = new JSDOM("<!doctype html><body></body>", { pretendToBeVisual: true });
for (const name of Object.getOwnPropertyNames(window))
  if (!(name in globalThis) || /Event(?:Target)?$/.test(name))
    Object.defineProperty(globalThis, name, { value: Reflect.get(window, name), configurable: true, writable: true });
await import("./fixture");
