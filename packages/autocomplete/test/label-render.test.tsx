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

test("GroupLabel takes render and names its group", () => {
  const { container } = render(
    <Autocomplete.Group>
      {/* biome-ignore lint/a11y/useHeadingContent: the part gives the heading its text. */}
      <Autocomplete.GroupLabel render={<h3 />}>People</Autocomplete.GroupLabel>
    </Autocomplete.Group>,
  );
  const heading = container.querySelector("h3");
  expect(heading?.textContent).toBe("People");
  expect(container.querySelector("[role=group]")?.getAttribute("aria-labelledby")).toBe(heading?.id);
});
