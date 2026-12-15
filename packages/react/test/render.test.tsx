import { fireEvent, render } from "@testing-library/react";
import { createRef, type Ref } from "react";
import { expect, test, vi } from "vitest";
import { Part, type PartProps } from "../src";

function Close({ render, ...props }: PartProps<"button"> & { ref?: Ref<HTMLButtonElement> }) {
  return (
    <Part render={render}>
      <button type="button" data-slot="close" className="part" {...props} />
    </Part>
  );
}

test("a part draws its own element without render", () => {
  const { container } = render(<Close aria-label="Close" />);
  expect(container.innerHTML).toBe('<button type="button" data-slot="close" class="part" aria-label="Close"></button>');
});

test("render as an element takes the part's props: class names joined, styles merged, both handlers and both refs", () => {
  const order: string[] = [];
  const own = createRef<HTMLDivElement>();
  const part = createRef<HTMLButtonElement>();
  const { container } = render(
    <Close
      ref={part}
      style={{ color: "red" }}
      onClick={() => order.push("part")}
      render={<div role="button" tabIndex={0} ref={own} className="mine" style={{ margin: 1 }} onClick={() => order.push("own")} />}
    />,
  );
  const a = container.querySelector("[role=button]");
  expect(a?.getAttribute("data-slot")).toBe("close");
  expect(a?.className).toBe("part mine");
  expect(a?.getAttribute("style")).toBe("color: red; margin: 1px;");
  if (a) fireEvent.click(a);
  expect(order).toEqual(["own", "part"]);
  expect(own.current).toBe(a);
  expect(part.current).toBe(a);
});

test("render as a function gets the part's props", () => {
  const draw = vi.fn((props: object) => <span {...props} />);
  const { container } = render(<Close render={draw} />);
  expect(draw).toHaveBeenCalledWith(expect.objectContaining({ "data-slot": "close", className: "part" }));
  expect(container.querySelector("span[data-slot=close]")).not.toBeNull();
});
