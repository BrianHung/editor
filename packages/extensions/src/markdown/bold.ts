import { markdownRules, htmlElement } from "@editor-components/markdown";
import { delimiterWriter } from "./defaults";

const element = htmlElement("html_strong", (tag) => tag === "strong" || tag === "b");

/** Bold as `**`, `__` or `<strong>`, whichever reads back where it opens (`delimiterWriter`). */
export const defineBoldMarkdown = () =>
  markdownRules.of({
    marks: { strong: delimiterWriter({ delimiter: "**", underscores: "__", element: "strong" }) },
    tokens: { strong: { mark: "strong" }, html_strong: { mark: "strong" } },
    plugins: [element],
  });
