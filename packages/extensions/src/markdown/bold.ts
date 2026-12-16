import { defineMarkdown, htmlElement } from "@editor-components/markdown";
import { emphasisWriter } from "./defaults";

const element = htmlElement("html_strong", (tag) => tag === "strong" || tag === "b");

/** Bold as `**`, `__` or `<strong>`, whichever reads back where it opens (`emphasisWriter`). */
export const defineBoldMarkdown = () =>
  defineMarkdown({
    marks: { strong: emphasisWriter("strong", { stars: "**", underscores: "__", element: "strong" }) },
    tokens: { strong: { mark: "strong" }, html_strong: { mark: "strong" } },
    plugins: [element],
  });
