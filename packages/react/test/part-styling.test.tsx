import * as stylex from "@stylexjs/stylex";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { forwardRef } from "react";
import { afterEach, expect, test } from "vitest";
import { type PartProps, preventEditorHandler } from "../src";
import { defaultAction, usePart } from "../src/utils";

afterEach(cleanup);

interface ToggleState {
  [key: string]: unknown;
  pressed: boolean;
  disabled: boolean;
}

// A part as the packages write theirs: its state, its own handler, and the app's props over them.
const Toggle = forwardRef<HTMLButtonElement, PartProps<"button", ToggleState> & { pressed: boolean; onToggle?: () => void }>(function Toggle(
  { pressed, onToggle, onClick, render: as, ...props },
  ref,
) {
  return usePart({
    render: as,
    ref,
    state: { pressed, disabled: false },
    defaultTagName: "button",
    base: { style: { touchAction: "manipulation" } },
    props: { type: "button", "data-slot": "toggle", "aria-pressed": pressed, ...props, onClick: defaultAction(onClick, () => onToggle?.()) },
  });
});

// Compiled StyleX: what `stylex.create` gives once the compiler has run. Its class names are branded
// strings only the compiler makes, so a literal stands in for them.
const compiled = { $$css: true, color: "x1e2nbdu", fontWeight: "x117nqv4" } as unknown as stylex.CompiledStyles;

test("a part takes classes, a state function, or stylex.props", () => {
  render(
    <>
      <Toggle pressed className="px-2 text-sm" />
      <Toggle pressed={false} className={(state) => (state.pressed ? "bg-accent" : "bg-transparent")} />
      <Toggle pressed {...stylex.props(compiled)} />
    </>,
  );
  const [tailwind, stateful, styled] = screen.getAllByRole("button");
  // the state is on each as data-* attributes: present ("") while true, absent while false
  for (const part of [tailwind, styled]) expect(part?.getAttribute("data-pressed")).toBe("");
  expect(stateful?.hasAttribute("data-pressed")).toBe(false);
  expect(stateful?.hasAttribute("data-disabled")).toBe(false);
  expect(tailwind?.className).toBe("px-2 text-sm");
  expect(stateful?.className).toBe("bg-transparent");
  expect(styled?.className).toBe("x1e2nbdu x117nqv4");
  // the style the part needs stays under the app's
  expect(tailwind?.style.touchAction).toBe("manipulation");
});

test("the app's handler runs first and can skip the part's", () => {
  const order: string[] = [];
  render(
    <>
      <Toggle pressed onToggle={() => order.push("part")} onClick={() => order.push("app")} />
      <Toggle
        pressed
        onToggle={() => order.push("skipped part")}
        onClick={(event) => {
          order.push("app skips");
          preventEditorHandler(event);
        }}
      />
    </>,
  );
  for (const button of screen.getAllByRole("button")) fireEvent.click(button);
  expect(order).toEqual(["app", "part", "app skips"]);
});
