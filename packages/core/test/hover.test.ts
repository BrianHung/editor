import { EditorView } from "prosemirror-view";
import { afterEach, expect, test, vi } from "vitest";
import { createState, nodeSpecs, PointerHover, requestMeasure } from "../src";

const nodes = nodeSpecs.of({
  doc: { content: "paragraph+" },
  paragraph: { content: "text*", toDOM: () => ["p", 0], parseDOM: [{ tag: "p" }] },
  text: {},
});

afterEach(() => vi.useRealTimers());

/** A pointer event as jsdom can make one: a mouse event of the pointer's type, with its `pointerType`. */
const pointer = (target: EventTarget, type: string, x: number, pointerType = "mouse") =>
  target.dispatchEvent(Object.assign(new MouseEvent(type, { bubbles: true, clientX: x, clientY: 0 }), { pointerType }));

test("a hover follows a hovering pointer, held past its grace", () => {
  // a mouse moves the value (a finger doesn't), the same one again changes nothing, a key forgets it, and leaving keeps it for the grace or while held
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  const place = document.body.appendChild(document.createElement("div"));
  const view = new EditorView(place, { state: createState(nodes) });
  const hover = new PointerHover<{ x: number }>(view, {
    over: "window",
    keys: "forget",
    grace: 100,
    equal: (a, b) => a.x === b.x,
    find: (_view, point) => (point && point.x >= 0 ? { x: point.x } : null),
  });
  let changes = 0;
  hover.subscribe(() => changes++);
  const move = (x: number, type = "mouse") => {
    pointer(window, "pointermove", x, type);
    requestMeasure.flush(view);
  };
  move(5);
  move(5);
  move(9, "touch");
  expect([hover.get(), changes]).toEqual([{ x: 5 }, 1]);
  move(-1);
  expect(hover.get()).toEqual({ x: 5 });
  vi.advanceTimersByTime(100);
  expect(hover.get()).toBeNull();
  move(5);
  hover.hold(true);
  move(-1);
  vi.advanceTimersByTime(500);
  expect(hover.get()).toEqual({ x: 5 });
  hover.hold(false);
  requestMeasure.flush(view);
  vi.advanceTimersByTime(100);
  expect(hover.get()).toBeNull();
  move(7);
  view.dom.dispatchEvent(new KeyboardEvent("keydown", { key: "a" }));
  requestMeasure.flush(view);
  vi.advanceTimersByTime(100);
  expect(hover.get()).toBeNull();
  hover.destroy();
  view.destroy();
  place.remove();
});
