import { cleanup, render } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
import { Autocomplete } from "../src/react";

afterEach(cleanup);

const option = { completion: { label: "Ada Lovelace" }, match: [], section: null, score: 0, source: 0 };

test("Label takes render when nothing matched", () => {
  const { container } = render(<Autocomplete.Label option={option} render={<strong data-x="1" />} />);
  expect(container.querySelector("strong[data-x]")?.textContent).toBe("Ada Lovelace");
});

test("Label takes render when the query matched part of the label, as every part does", () => {
  const { container } = render(<Autocomplete.Label option={{ ...option, match: [[0, 2]] }} render={<strong data-x="1" />} />);
  // The matched branch returns a bare <span>, dropping `render`.
  expect(container.querySelector("strong[data-x]")?.textContent).toBe("Ada Lovelace");
});

test("Group's heading takes render through labelProps, as a part's props do", () => {
  // biome-ignore lint/a11y/useHeadingContent: the part gives the heading its label.
  const { container } = render(<Autocomplete.Group label="People" labelProps={{ render: <h3 /> }} />);
  // `labelProps` is PartProps<"div">, but it is spread on a plain <div>: `render` lands on the DOM.
  expect(container.querySelector("h3")?.textContent).toBe("People");
});
