import { fireEvent, render } from "@testing-library/react";
import { expect, test } from "vitest";
import { Part, type PartProps } from "../src";

function Close({ render, ...props }: PartProps<"button">) {
  return (
    <Part render={render}>
      <button type="button" data-slot="close" className="part" {...props} />
    </Part>
  );
}

// A wrapper passing its own optional props through (`onClick={props.onClick}`) is the common shape of a
// render element; an explicit `undefined` is "not given" in React, and in Base UI's mergeProps.
test("a render element's explicitly-undefined handler or class doesn't drop the part's", () => {
  let clicked = 0;
  const maybe: (() => void) | undefined = undefined;
  const { container } = render(<Close onClick={() => clicked++} render={<button type="button" onClick={maybe} className={undefined} />} />);
  const button = container.querySelector("button");
  if (button) fireEvent.click(button);
  expect(button?.className).toBe("part");
  expect(clicked).toBe(1);
});
