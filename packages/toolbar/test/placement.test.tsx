import { docOf } from "@editor-components/test-utils";
import { basicSetup } from "@editor-components/basic";
import { Editor, type VirtualAnchor } from "@editor-components/react";
import { act, cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { bubbleMenu } from "../src";
import type { BubblePlacement, BubblePosition } from "../src/react";
import { useBubblePlacement } from "../src/react/use-bubble-menu";

type BubblePlacementResult = BubblePosition;

// Where the toolbar goes, for every placement, on a phone or not, with room beside the column or
// without: docked on a phone whatever the placement; beside only where its width fits; else above,
// or after the selection.

const COLUMN_END = 700;
const POPUP_WIDTH = 200;
const selection: VirtualAnchor = { getBoundingClientRect: () => new DOMRect(100, 50, 80, 20), contextElement: undefined };
const end: VirtualAnchor = { getBoundingClientRect: () => new DOMRect(180, 50, 0, 20), contextElement: undefined };

let phone = false;
let screenWidth = 1200;
beforeEach(() => {
  vi.stubGlobal("matchMedia", (query: string) => ({ matches: phone, media: query, addEventListener() {}, removeEventListener() {} }));
  vi.spyOn(document.documentElement, "clientWidth", "get").mockImplementation(() => screenWidth);
  vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockImplementation(() => POPUP_WIDTH);
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(() => new DOMRect(0, 0, COLUMN_END, 400));
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

let found: BubblePlacementResult | undefined;
function Probe({ placement }: { placement: BubblePlacement }) {
  const result = useBubblePlacement({ open: true, anchor: selection, endAnchor: end }, { placement });
  found = result;
  return <div ref={result.ref} />;
}

function place(placement: BubblePlacement): BubblePlacementResult {
  found = undefined;
  render(
    <Editor.Root extensions={[basicSetup(), bubbleMenu()]} defaultContent={docOf(basicSetup(), ({ doc, p }) => doc(p("hello")))}>
      <Editor.Content />
      <Probe placement={placement} />
    </Editor.Root>,
  );
  if (!found) throw new Error("not rendered");
  return found;
}

test.each([
  { placement: "above", phone: false, room: true, side: "top", at: selection },
  { placement: "after", phone: false, room: true, side: "bottom", at: end },
  { placement: "beside", phone: false, room: true, side: "right", at: "column" },
  { placement: "beside", phone: false, room: false, side: "bottom", at: end },
  { placement: "beside", phone: true, room: true, side: "top", at: "dock" },
  { placement: "after", phone: true, room: true, side: "top", at: "dock" },
] as const)("$placement, phone $phone, room $room: $side of the $at", ({ placement, phone: onPhone, room, side, at }) => {
  phone = onPhone;
  screenWidth = room ? COLUMN_END + 16 + POPUP_WIDTH : COLUMN_END + 16 + POPUP_WIDTH - 1;
  const result = place(placement);
  expect(result.side).toBe(side);
  const box = result.anchor?.getBoundingClientRect();
  if (at === "column") expect([box?.x, box?.y]).toEqual([COLUMN_END, 50]);
  else if (at === "dock") expect(box?.y).toBe(innerHeight);
  else if (at === end) expect(box?.x).toBe(180 + 16);
  else expect(box).toEqual(selection.getBoundingClientRect());
  expect(result.hidesWithAnchor).toBe(side === "top" ? at !== "dock" : side === "right");
});

test("beside the column, it fits again after a resize", () => {
  const observers: (() => void)[] = [];
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(changed: () => void) {
        observers.push(changed);
      }
      observe() {}
      disconnect() {}
    },
  );
  phone = false;
  screenWidth = COLUMN_END + 16 + POPUP_WIDTH;
  expect(place("beside").side).toBe("right");
  screenWidth -= 1;
  act(() => {
    for (const changed of observers) changed();
  });
  expect(found?.side).toBe("bottom");
});
